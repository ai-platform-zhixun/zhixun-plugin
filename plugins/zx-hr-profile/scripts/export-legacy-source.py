"""Run inside the existing HR statistics container for the one-time migration."""
import json
import sys
from contextlib import closing

sys.path.insert(0, "/srv/hr")
from psycopg2 import sql
from query_hr import connect, use_edition

with use_edition("拟真版"), closing(connect()) as db, db, db.cursor() as cur:
    cur.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
    cur.execute("SELECT current_user,current_setting('transaction_read_only'),current_database()")
    if cur.fetchone() != ("hr_core_ro", "on", "hr_sim_20261219"):
        raise RuntimeError("Unexpected source role or edition")
    for table in json.loads(sys.argv[1]):
        columns = sql.SQL(",").join(map(sql.Identifier, table[2]))
        relation = sql.Identifier(*table[:2])
        cur.execute(
            sql.SQL("SELECT {} FROM {} LIMIT 0").format(columns, relation)
        )
        column_types = []
        for col in cur.description:
            with db.cursor() as metadata:
                metadata.execute("SELECT format_type(%s, NULL)", (col.type_code,))
                column_types.append([col.name, metadata.fetchone()[0]])
        print(json.dumps(column_types, ensure_ascii=True))
        cur.copy_expert(
            sql.SQL("COPY (SELECT row_to_json(t)::text FROM (SELECT {} FROM {}) t) TO STDOUT WITH (FORMAT csv, QUOTE E'\\x01', DELIMITER E'\\x02')").format(columns, relation),
            sys.stdout,
        )
        print("END")
