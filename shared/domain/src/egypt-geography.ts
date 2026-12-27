type Region = 'cairo' | 'alexandria' | 'delta' | 'canal' | 'upper' | 'redsea' | 'sinai' | 'matrouh';

const places: Array<[string, Region, string[]]> = [
  ['cairo', 'cairo', ['Cairo', 'القاهرة', 'القاهره']],
  ['new-cairo', 'cairo', ['New Cairo', 'التجمع الخامس', 'التجمع', 'القاهرة الجديدة']],
  ['nasr-city', 'cairo', ['Nasr City', 'مدينة نصر']],
  ['heliopolis', 'cairo', ['Heliopolis', 'مصر الجديدة']],
  ['maadi', 'cairo', ['Maadi', 'المعادي']],
  ['giza', 'cairo', ['Giza', 'الجيزة']],
  ['mohandessin', 'cairo', ['Mohandessin', 'المهندسين']],
  ['october', 'cairo', ['6th of October City', '6th of October', 'October City', 'مدينة أكتوبر', 'السادس من أكتوبر', '6 أكتوبر']],
  ['sheikh-zayed', 'cairo', ['Sheikh Zayed', 'الشيخ زايد']],
  ['alexandria', 'alexandria', ['Alexandria', 'الإسكندرية', 'اسكندرية']],
  ['borg-el-arab', 'alexandria', ['Borg El Arab', 'برج العرب']],
  ['mansoura', 'delta', ['Mansoura', 'المنصورة', 'Dakahlia', 'الدقهلية']],
  ['tanta', 'delta', ['Tanta', 'طنطا', 'Gharbia', 'الغربية']],
  ['mahalla', 'delta', ['El Mahalla El Kubra', 'Mahalla', 'المحلة الكبرى', 'المحلة']],
  ['damietta', 'delta', ['Damietta', 'دمياط']],
  ['zagazig', 'delta', ['Zagazig', 'الزقازيق', 'Sharqia', 'الشرقية']],
  ['banha', 'delta', ['Banha', 'بنها', 'Qalyubia', 'القليوبية']],
  ['shibin', 'delta', ['Shibin El Kom', 'Shebin El Kom', 'شبين الكوم', 'Monufia', 'المنوفية', 'Sadat City', 'مدينة السادات']],
  ['damanhour', 'delta', ['Damanhour', 'دمنهور', 'Beheira', 'البحيرة']],
  ['kafr-el-sheikh', 'delta', ['Kafr El Sheikh', 'كفر الشيخ']],
  ['ramadan', 'delta', ['10th of Ramadan City', '10th of Ramadan', 'العاشر من رمضان']],
  ['obour', 'cairo', ['Obour', 'العبور']],
  ['port-said', 'canal', ['Port Said', 'بورسعيد']],
  ['ismailia', 'canal', ['Ismailia', 'الإسماعيلية']],
  ['suez', 'canal', ['Suez', 'السويس']],
  ['fayoum', 'upper', ['Fayoum', 'Faiyum', 'الفيوم']],
  ['beni-suef', 'upper', ['Beni Suef', 'بني سويف']],
  ['minya', 'upper', ['Minya', 'المنيا']],
  ['assiut', 'upper', ['Assiut', 'Asyut', 'أسيوط']],
  ['sohag', 'upper', ['Sohag', 'سوهاج']],
  ['qena', 'upper', ['Qena', 'قنا']],
  ['luxor', 'upper', ['Luxor', 'الأقصر']],
  ['aswan', 'upper', ['Aswan', 'أسوان']],
  ['hurghada', 'redsea', ['Hurghada', 'الغردقة']],
  ['marsa-alam', 'redsea', ['Marsa Alam', 'مرسى علم']],
  ['sharm', 'sinai', ['Sharm El Sheikh', 'شرم الشيخ']],
  ['arish', 'sinai', ['Arish', 'العريش']],
  ['matrouh', 'matrouh', ['Marsa Matrouh', 'Matrouh', 'مرسى مطروح', 'مطروح']]
];

const regions: Array<[Region, string[]]> = [
  ['cairo', ['Greater Cairo', 'القاهرة الكبرى']],
  ['delta', ['Nile Delta', 'Delta governorates', 'الدلتا', 'دلتا النيل']],
  ['canal', ['Canal cities', 'Canal governorates', 'Suez Canal', 'مدن القناة', 'محافظات القناة']],
  ['upper', ['Upper Egypt', 'الصعيد', 'صعيد مصر']],
  ['sinai', ['Sinai', 'سيناء']],
  ['redsea', ['Red Sea', 'البحر الأحمر']]
];

export function normalizeGeography(value: string): string {
  return ` ${value.toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
}

function contains(text: string, phrase: string): boolean {
  return text.includes(normalizeGeography(phrase));
}

const aliases = places
  .flatMap(([id, , names]) => names.map((name) => ({ id, name: normalizeGeography(name) })))
  .sort((a, b) => b.name.length - a.name.length);

export type EgyptArea = {
  places: Set<string>;
  regions: Set<Region>;
  country: boolean;
  remainder: string;
};

export function parseEgyptArea(value: string): EgyptArea {
  let text = normalizeGeography(value);
  const result: EgyptArea = { places: new Set(), regions: new Set(), country: false, remainder: '' };
  for (const [region, names] of regions) {
    for (const name of names) {
      const normalized = normalizeGeography(name);
      if (text.includes(normalized)) {
        result.regions.add(region);
        text = text.replaceAll(normalized, ' ');
      }
    }
  }
  for (const alias of aliases) {
    if (text.includes(alias.name)) {
      result.places.add(alias.id);
      text = text.replaceAll(alias.name, ' ');
    }
  }
  // Arabic conjunctions can be attached to the following place name.
  const words = text.trim().split(/\s+/).filter(Boolean);
  const remaining: string[] = [];
  for (const word of words) {
    if (word.startsWith('و') && word.length > 2) {
      const stripped = normalizeGeography(word.slice(1));
      const alias = aliases.find((a) => a.name === stripped);
      const region = regions.find(([, names]) => names.some((name) => normalizeGeography(name) === stripped));
      if (alias) { result.places.add(alias.id); continue; }
      if (region) { result.regions.add(region[0]); continue; }
    }
    if (['egypt', 'مصر', 'eg', 'بمصر', 'ومصر'].includes(word)) {
      result.country = true;
      continue;
    }
    remaining.push(word);
  }
  result.remainder = remaining.join(' ');
  return result;
}

const regionOf = new Map(places.map(([id, region]) => [id, region]));

export function hasEgyptGeography(area: EgyptArea): boolean {
  return area.country || area.places.size > 0 || area.regions.size > 0;
}

/** Returns undefined when neither side describes a known Egyptian location. */
export function egyptCoverageMatch(required: string, coverage: string): boolean | undefined {
  const req = parseEgyptArea(required);
  const area = parseEgyptArea(coverage);
  if (!hasEgyptGeography(req) || !hasEgyptGeography(area)) return undefined;

  for (const place of req.places) {
    if (area.places.has(place)) return true;
    const region = regionOf.get(place);
    if (region && area.regions.has(region)) return true;
  }
  for (const region of req.regions) {
    if (area.regions.has(region)) return true;
  }

  const requiredSpecific = req.places.size > 0 || req.regions.size > 0;
  const coverageSpecific = area.places.size > 0 || area.regions.size > 0;
  if (area.country && !coverageSpecific) return true;

  // "Cairo, Egypt" names a city within Egypt. Explicit nationwide wording expands it.
  if (area.country && coverageSpecific) {
    const normalized = normalizeGeography(coverage);
    if (['all egypt', 'all of egypt', 'entire egypt', 'nationwide', 'جميع محافظات مصر', 'كل مصر', 'جميع انحاء مصر', 'كامل مصر']
      .some((phrase) => contains(normalized, phrase))) return true;
  }

  // A country-only request can be served by a provider located anywhere in that country.
  if (!requiredSpecific && req.country) return true;
  return false;
}

export function isLocalEgyptArea(value: string): boolean {
  const area = parseEgyptArea(value);
  if (!area.places.size && !area.regions.size) return false;
  const normalized = normalizeGeography(value);
  return !['all egypt', 'all of egypt', 'entire egypt', 'nationwide', 'جميع محافظات مصر', 'كل مصر', 'جميع انحاء مصر', 'كامل مصر']
    .some((phrase) => contains(normalized, phrase));
}
