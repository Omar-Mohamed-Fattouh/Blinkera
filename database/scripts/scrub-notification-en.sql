-- Strip legacy English sentence suffixes so UI kind templates own the copy.
UPDATE notifications
SET body = regexp_replace(body, ' received a new proposal\.?$', '', 'i')
WHERE body ~* ' received a new proposal\.?$';

UPDATE notifications
SET body = regexp_replace(body, ' matches your listed capabilities\.?$', '', 'i')
WHERE body ~* ' matches your listed capabilities\.?$';

UPDATE notifications
SET body = regexp_replace(body, ' is live and eligible providers can respond\.?$', '', 'i')
WHERE body ~* ' is live and eligible providers can respond\.?$';

UPDATE notifications
SET
  body = regexp_replace(body, 'SYNTH Project ([0-9]+)', E'\u0645\u0634\u0631\u0648\u0639 \u062a\u062c\u0631\u064a\u0628\u064a \\1', 'g'),
  title = regexp_replace(title, 'SYNTH Project ([0-9]+)', E'\u0645\u0634\u0631\u0648\u0639 \u062a\u062c\u0631\u064a\u0628\u064a \\1', 'g')
WHERE body LIKE '%SYNTH%' OR title LIKE '%SYNTH%';
