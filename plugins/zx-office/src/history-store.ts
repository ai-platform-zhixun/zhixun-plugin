/** Local DOCX recovery. The renderer never chooses a filesystem destination. */
import { DatabaseSync } from 'node:sqlite'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'

type Protection = {
  encryptString(value: string): Buffer
  decryptString(value: Buffer): string
}
type Version = {
  session: string
  file: string | null
  kind: 'draft' | 'before' | 'manual'
  name: string
  text: string
  bytes: Buffer
}
const MAX_BYTES = 32 * 1024 * 1024
const QUOTA = 256 * 1024 * 1024

function documentKey(file: string | null, session: string) {
  return file ? createHash('sha256').update(file.toLowerCase()).digest('hex') : session
}

/** A transaction publishes the new snapshot and retires its predecessor together. */
export class WordHistory {
  private readonly db: DatabaseSync
  private readonly protection: Protection

  constructor(path: string, protection: Protection) {
    this.db = new DatabaseSync(path)
    this.protection = protection
    this.db.exec('PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL;')
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, session TEXT, doc TEXT, kind TEXT, name TEXT, created INTEGER, payload BLOB);' +
      'CREATE INDEX IF NOT EXISTS by_doc ON versions(doc,kind,created);' +
      "CREATE UNIQUE INDEX IF NOT EXISTS current_draft ON versions(session) WHERE kind='draft';" +
      'CREATE TABLE IF NOT EXISTS documents (identity TEXT PRIMARY KEY, hash TEXT NOT NULL, id TEXT NOT NULL);' +
      'CREATE TABLE IF NOT EXISTS identities (identity TEXT PRIMARY KEY, path TEXT, hash TEXT);' +
      'CREATE TABLE IF NOT EXISTS review_turns (doc TEXT PRIMARY KEY, hash TEXT NOT NULL, spans TEXT NOT NULL);'
    )
  }

  // A saved document remembers protected file references, never source text.
  // Lazy setup keeps the existing save and recovery store usable if setup fails.
  private materialTable(){
    this.db.exec('CREATE TABLE IF NOT EXISTS word_sources_v1 (doc TEXT PRIMARY KEY, links BLOB NOT NULL)')
    const columns=this.db.prepare('PRAGMA table_info(word_sources_v1)').all()
    if(columns.length!==2||!columns.some(c=>c.name==='doc'&&c.type==='TEXT'&&c.pk===1)||
       !columns.some(c=>c.name==='links'&&c.type==='BLOB'&&c.notnull===1))throw Error('文档附件关联版本不兼容。')
  }
  sourceLinks(doc:string):{path:string;digest:string;identity:string}[]{
    this.materialTable()
    const row=this.db.prepare('SELECT links FROM word_sources_v1 WHERE doc=?').get(doc)
    if(!row)return []
    const data=JSON.parse(this.protection.decryptString(Buffer.from(row.links as Uint8Array)))
    if(data.doc!==doc||!Array.isArray(data.links)||data.links.length>12)throw Error('文档附件关联已失效。')
    return data.links
  }
  setSourceLinks(doc:string,links:{path:string;digest:string;identity:string}[]){
    this.materialTable()
    if(!links.length){this.db.prepare('DELETE FROM word_sources_v1 WHERE doc=?').run(doc);return}
    if(links.length>12)throw Error('附件过多。')
    const data=this.protection.encryptString(JSON.stringify({doc,links}))
    this.db.prepare('INSERT OR REPLACE INTO word_sources_v1(doc,links) VALUES(?,?)').run(doc,data)
  }

  /** @param v Complete DOCX and a bounded text preview. @returns Opaque version ID. */
  put(v: Version): string {
    if (!['draft','before','manual'].includes(v.kind) || !/^[a-f0-9-]{36}$/.test(v.session) ||
        !Buffer.isBuffer(v.bytes) || v.bytes.length < 4 || v.bytes.readUInt32LE(0) !== 0x04034b50)
      throw Error('文档内容无效，未建立版本。')
    if (v.bytes.length > MAX_BYTES) throw Error('文档超过 32 MB，请手动另存。')
    const id = randomUUID()
    const doc = documentKey(v.file,v.session)
    const key = randomBytes(32)
    const sealed = this.protection.encryptString(key.toString('base64'))
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm',key,iv)
    cipher.setAAD(Buffer.from(id))
    const preview = Buffer.from(v.text.slice(0,100_000))
    const sizes = Buffer.alloc(8)
    sizes.writeUInt32LE(sealed.length)
    sizes.writeUInt32LE(preview.length,4)
    const body = Buffer.concat([cipher.update(sizes.subarray(4)),cipher.update(preview),cipher.update(v.bytes),cipher.final()])
    const payload = Buffer.concat([sizes.subarray(0,4),sealed,iv,cipher.getAuthTag(),body])
    const db = this.db
    db.exec('BEGIN IMMEDIATE')
    try {
      if (v.kind === 'draft') this.saved(v.session)
      else db.prepare("DELETE FROM versions WHERE id IN (SELECT id FROM versions WHERE doc=? AND kind!='draft' ORDER BY created DESC,rowid DESC LIMIT -1 OFFSET 19)").run(doc)
      const used = Number(db.prepare('SELECT coalesce(sum(length(payload)),0) AS n FROM versions').get()?.n)
      if (used + payload.length > QUOTA) throw Error('版本空间已满，请删除不需要的记录后重试。')
      const row = db.prepare('INSERT INTO versions VALUES(?,?,?,?,?,?,?)')
      row.run(id,v.session,doc,v.kind,v.name.slice(0,255),Date.now(),payload)
      db.exec('COMMIT')
      return id
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  /** @returns Newest entries first, with the current document marked for comparison. */
  list(file: string | null = null, session = '') {
    return this.db.prepare("SELECT id,kind,name,created,doc=? AS selected,session=? AS active FROM versions ORDER BY kind='draft' DESC,created DESC,rowid DESC").all(documentKey(file,session),session)
  }

  /** @param id Snapshot selected by the user. @returns Authenticated document and preview. */
  read(id: string) {
    const row = this.db.prepare('SELECT name,payload FROM versions WHERE id=?').get(id)
    if (!row || !(row.payload instanceof Uint8Array)) throw Error('此版本已更新或删除，请重新选择。')
    const payload = Buffer.from(row.payload)
    const offset = 4+payload.readUInt32LE()
    const key = Buffer.from(this.protection.decryptString(payload.subarray(4,offset)),'base64')
    const decipher = createDecipheriv('aes-256-gcm',key,payload.subarray(offset,offset+12))
    decipher.setAAD(Buffer.from(id))
    decipher.setAuthTag(payload.subarray(offset+12,offset+28))
    const data = Buffer.concat([decipher.update(payload.subarray(offset+28)),decipher.final()])
    const end = 4+data.readUInt32LE()
    return { name:String(row.name), text:data.toString('utf8',4,end), bytes:data.subarray(end) }
  }

  /** @param session Only retire the active edit session's draft after a confirmed save. */
  saved(session: string) {
    this.db.prepare("DELETE FROM versions WHERE session=? AND kind='draft'").run(session)
  }

  /** @param id One explicitly confirmed record. */
  remove(id: string) {
    this.db.prepare('DELETE FROM versions WHERE id=?').run(id)
  }

  /** Only a confirmed editor save may transfer identity across an atomic replacement. */
  document(identity:string,hash:string,saved?:string){
    const row=this.db.prepare('SELECT id FROM documents WHERE identity=? AND hash=?').get(identity,hash)
    const id=saved??(typeof row?.id==='string'?row.id:randomUUID())
    this.db.prepare('INSERT OR REPLACE INTO documents VALUES(?,?,?)').run(identity,hash,id)
    return id
  }

  /** @param identity Stable volume and file index. @returns Last known location and hash. */
  known(identity: string) {
    return this.db.prepare('SELECT path,hash FROM identities WHERE identity=?').get(identity)
  }

  /** Keep a file rename separate from Save As, which creates a second independent file. */
  remember(identity: string, path: string, hash: string, movedFrom?: string) {
    if (movedFrom) this.db.prepare('UPDATE versions SET doc=?,name=? WHERE doc=?')
      .run(documentKey(path,''),path.split(/[\\/]/).pop()!,documentKey(movedFrom,''))
    this.db.prepare('INSERT OR REPLACE INTO identities VALUES(?,?,?)').run(identity,path,hash)
  }

  /** Release the local database during shutdown and in integration tests. */
  close() { this.db.close() }

  // Store positions and opaque turn tokens only. An externally changed file
  // must never inherit bulk actions from the previous version at that path.
  reviewTurns(file: string, hash: string, spans?: unknown) {
    const key = documentKey(file, '')
    if (spans === undefined) {
      const row = this.db.prepare('SELECT spans FROM review_turns WHERE doc=? AND hash=?').get(key, hash)
      return typeof row?.spans === 'string' ? JSON.parse(row.spans) : []
    }
    if (!Array.isArray(spans) || spans.length > 5000 || spans.some(s =>
      !Array.isArray(s) || s.length !== 4 || !Number.isSafeInteger(s[0]) || s[0] < 0 ||
      !Number.isSafeInteger(s[1]) || s[1] <= s[0] || !['ins','del'].includes(s[2]) ||
      typeof s[3] !== 'string' || !/^[0-9a-f-]{36}$/.test(s[3]))) throw Error('无效的修订分组。')
    if (!spans.length) this.db.prepare('DELETE FROM review_turns WHERE doc=?').run(key)
    else {
      this.db.prepare('INSERT OR REPLACE INTO review_turns VALUES (?,?,?)').run(key, hash, JSON.stringify(spans))
      this.db.exec('DELETE FROM review_turns WHERE rowid IN (SELECT rowid FROM review_turns ORDER BY rowid DESC LIMIT -1 OFFSET 200)')
    }
    return true
  }
}
