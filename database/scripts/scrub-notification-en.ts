import postgres from 'postgres';

const url = process.env.DATABASE_URL ?? 'postgresql://psql:123456@127.0.0.1:5432/Blinkera';

async function main() {
  const sql = postgres(url, { max: 1, prepare: false });

  const matchPhrase = await sql`
    UPDATE notifications
    SET body = replace(body, ' matches your listed capabilities.', ' يطابق قدراتك المدرجة.')
    WHERE body LIKE '%matches your listed capabilities%'
  `;
  console.log('matchPhrase', matchPhrase.count);

  const synth = await sql`
    UPDATE notifications
    SET
      body = regexp_replace(body, 'SYNTH Project ([0-9]+)', 'مشروع تجريبي \\1', 'g'),
      title = regexp_replace(title, 'SYNTH Project ([0-9]+)', 'مشروع تجريبي \\1', 'g')
    WHERE body LIKE '%SYNTH%' OR title LIKE '%SYNTH%'
  `;
  console.log('synth', synth.count);

  const leftover = await sql`
    SELECT left(body, 160) AS body
    FROM notifications
    WHERE body ~ '[A-Za-z]{5,}'
    LIMIT 10
  `;
  console.log('leftover samples', leftover);

  await sql.end({ timeout: 5 });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
