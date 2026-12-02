import pg from 'pg';

const url = process.env.DATABASE_URL ?? 'postgresql://blinkera:blinkera_local_dev@127.0.0.1:5433/blinkera';

async function main() {
  const client = new pg.Client({ connectionString: url });
  await client.connect();

  const matchPhrase = await client.query(
    `UPDATE notifications
     SET body = replace(body, ' matches your listed capabilities.', ' يطابق قدراتك المدرجة.')
     WHERE body LIKE '%matches your listed capabilities%'`
  );
  console.log('matchPhrase', matchPhrase.rowCount);

  const synth = await client.query(
    `UPDATE notifications
     SET
       body = regexp_replace(body, 'SYNTH Project ([0-9]+)', 'مشروع تجريبي \\1', 'g'),
       title = regexp_replace(title, 'SYNTH Project ([0-9]+)', 'مشروع تجريبي \\1', 'g')
     WHERE body LIKE '%SYNTH%' OR title LIKE '%SYNTH%'`
  );
  console.log('synth', synth.rowCount);

  const leftover = await client.query(
    `SELECT left(body, 160) AS body
     FROM notifications
     WHERE body ~ '[A-Za-z]{5,}'
     LIMIT 10`
  );
  console.log('leftover samples', leftover.rows);

  await client.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
