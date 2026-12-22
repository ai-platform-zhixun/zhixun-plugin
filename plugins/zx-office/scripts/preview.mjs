// Create the candidate only after the archive has passed its verification.
// The shared desktop manifest continues to select approved releases.
import './pack.mjs'
await import('./candidate.mjs')
console.log('Prepared integrated preview manifest')
