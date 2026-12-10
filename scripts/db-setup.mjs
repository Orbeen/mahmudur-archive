// Applies db/schema.sql and makes sure the person profile row exists.
import fs from 'node:fs';
import pg from 'pg';

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
const { rowCount } = await db.query('SELECT 1 FROM person_profile');
if (!rowCount) {
  await db.query(
    `INSERT INTO person_profile (name_en, name_bn, name_variants) VALUES ($1,$2,$3)`,
    ['Mahmudur Rahman', 'মাহমুদুর রহমান', ['Dr. Mahmudur Rahman', 'ড. মাহমুদুর রহমান']]
  );
}
await db.end();
console.log('Database ready.');
