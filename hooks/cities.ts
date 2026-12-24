// Cities to choose from, so a place can be set with no network at all.
// Name | country | latitude | longitude | time zone
const LIST = `
Mississauga|Canada|43.589|-79.644|America/Toronto
Toronto|Canada|43.651|-79.383|America/Toronto
Brampton|Canada|43.732|-79.762|America/Toronto
Hamilton|Canada|43.256|-79.871|America/Toronto
Ottawa|Canada|45.421|-75.697|America/Toronto
Montreal|Canada|45.502|-73.567|America/Toronto
London, Ontario|Canada|42.984|-81.246|America/Toronto
Winnipeg|Canada|49.895|-97.138|America/Winnipeg
Calgary|Canada|51.045|-114.072|America/Edmonton
Edmonton|Canada|53.546|-113.494|America/Edmonton
Vancouver|Canada|49.283|-123.121|America/Vancouver
Halifax|Canada|44.649|-63.575|America/Halifax
New York|United States|40.713|-74.006|America/New_York
Newark|United States|40.736|-74.172|America/New_York
Philadelphia|United States|39.953|-75.165|America/New_York
Washington DC|United States|38.907|-77.037|America/New_York
Boston|United States|42.360|-71.059|America/New_York
Atlanta|United States|33.749|-84.388|America/New_York
Miami|United States|25.762|-80.192|America/New_York
Orlando|United States|28.538|-81.379|America/New_York
Detroit|United States|42.331|-83.046|America/Detroit
Dearborn|United States|42.322|-83.176|America/Detroit
Chicago|United States|41.878|-87.630|America/Chicago
Minneapolis|United States|44.978|-93.265|America/Chicago
Houston|United States|29.760|-95.370|America/Chicago
Dallas|United States|32.777|-96.797|America/Chicago
Austin|United States|30.267|-97.743|America/Chicago
Denver|United States|39.739|-104.990|America/Denver
Phoenix|United States|33.448|-112.074|America/Phoenix
Los Angeles|United States|34.052|-118.244|America/Los_Angeles
San Francisco|United States|37.775|-122.419|America/Los_Angeles
San Jose|United States|37.338|-121.886|America/Los_Angeles
San Diego|United States|32.716|-117.161|America/Los_Angeles
Seattle|United States|47.606|-122.332|America/Los_Angeles
Mexico City|Mexico|19.433|-99.133|America/Mexico_City
Sao Paulo|Brazil|-23.551|-46.633|America/Sao_Paulo
Buenos Aires|Argentina|-34.604|-58.382|America/Argentina/Buenos_Aires
Port of Spain|Trinidad and Tobago|10.654|-61.502|America/Port_of_Spain
Georgetown|Guyana|6.801|-58.155|America/Guyana
London|United Kingdom|51.507|-0.128|Europe/London
Birmingham|United Kingdom|52.486|-1.890|Europe/London
Manchester|United Kingdom|53.481|-2.242|Europe/London
Bradford|United Kingdom|53.796|-1.759|Europe/London
Leeds|United Kingdom|53.801|-1.549|Europe/London
Leicester|United Kingdom|52.637|-1.140|Europe/London
Glasgow|United Kingdom|55.864|-4.252|Europe/London
Dublin|Ireland|53.350|-6.260|Europe/Dublin
Paris|France|48.857|2.352|Europe/Paris
Marseille|France|43.296|5.370|Europe/Paris
Lyon|France|45.764|4.836|Europe/Paris
Brussels|Belgium|50.850|4.352|Europe/Brussels
Amsterdam|Netherlands|52.368|4.904|Europe/Amsterdam
Rotterdam|Netherlands|51.924|4.478|Europe/Amsterdam
Berlin|Germany|52.520|13.405|Europe/Berlin
Hamburg|Germany|53.551|9.994|Europe/Berlin
Cologne|Germany|50.938|6.960|Europe/Berlin
Frankfurt|Germany|50.110|8.682|Europe/Berlin
Munich|Germany|48.135|11.582|Europe/Berlin
Vienna|Austria|48.208|16.373|Europe/Vienna
Zurich|Switzerland|47.377|8.541|Europe/Zurich
Madrid|Spain|40.417|-3.704|Europe/Madrid
Barcelona|Spain|41.385|2.173|Europe/Madrid
Rome|Italy|41.903|12.496|Europe/Rome
Milan|Italy|45.464|9.190|Europe/Rome
Copenhagen|Denmark|55.676|12.568|Europe/Copenhagen
Stockholm|Sweden|59.329|18.069|Europe/Stockholm
Malmo|Sweden|55.605|13.004|Europe/Stockholm
Oslo|Norway|59.914|10.752|Europe/Oslo
Helsinki|Finland|60.170|24.938|Europe/Helsinki
Sarajevo|Bosnia and Herzegovina|43.856|18.413|Europe/Sarajevo
Moscow|Russia|55.756|37.617|Europe/Moscow
Istanbul|Turkey|41.008|28.978|Europe/Istanbul
Ankara|Turkey|39.933|32.860|Europe/Istanbul
Makkah|Saudi Arabia|21.423|39.826|Asia/Riyadh
Madinah|Saudi Arabia|24.469|39.611|Asia/Riyadh
Riyadh|Saudi Arabia|24.714|46.675|Asia/Riyadh
Jeddah|Saudi Arabia|21.486|39.193|Asia/Riyadh
Dammam|Saudi Arabia|26.434|50.103|Asia/Riyadh
Dubai|United Arab Emirates|25.205|55.271|Asia/Dubai
Abu Dhabi|United Arab Emirates|24.454|54.377|Asia/Dubai
Sharjah|United Arab Emirates|25.346|55.421|Asia/Dubai
Doha|Qatar|25.285|51.531|Asia/Qatar
Kuwait City|Kuwait|29.376|47.977|Asia/Kuwait
Manama|Bahrain|26.228|50.586|Asia/Bahrain
Muscat|Oman|23.588|58.383|Asia/Muscat
Sanaa|Yemen|15.369|44.191|Asia/Aden
Amman|Jordan|31.954|35.911|Asia/Amman
Jerusalem|Palestine|31.769|35.216|Asia/Hebron
Gaza|Palestine|31.502|34.467|Asia/Gaza
Beirut|Lebanon|33.894|35.502|Asia/Beirut
Damascus|Syria|33.514|36.277|Asia/Damascus
Baghdad|Iraq|33.315|44.366|Asia/Baghdad
Tehran|Iran|35.689|51.389|Asia/Tehran
Kabul|Afghanistan|34.555|69.208|Asia/Kabul
Karachi|Pakistan|24.861|67.001|Asia/Karachi
Lahore|Pakistan|31.520|74.359|Asia/Karachi
Islamabad|Pakistan|33.684|73.048|Asia/Karachi
Rawalpindi|Pakistan|33.565|73.017|Asia/Karachi
Faisalabad|Pakistan|31.450|73.135|Asia/Karachi
Peshawar|Pakistan|34.015|71.525|Asia/Karachi
Delhi|India|28.614|77.209|Asia/Kolkata
Mumbai|India|19.076|72.878|Asia/Kolkata
Hyderabad|India|17.385|78.487|Asia/Kolkata
Bengaluru|India|12.972|77.595|Asia/Kolkata
Chennai|India|13.083|80.271|Asia/Kolkata
Kolkata|India|22.573|88.364|Asia/Kolkata
Lucknow|India|26.847|80.946|Asia/Kolkata
Dhaka|Bangladesh|23.810|90.413|Asia/Dhaka
Chittagong|Bangladesh|22.357|91.783|Asia/Dhaka
Colombo|Sri Lanka|6.927|79.861|Asia/Colombo
Male|Maldives|4.175|73.509|Indian/Maldives
Tashkent|Uzbekistan|41.299|69.240|Asia/Tashkent
Almaty|Kazakhstan|43.239|76.889|Asia/Almaty
Kuala Lumpur|Malaysia|3.139|101.687|Asia/Kuala_Lumpur
Johor Bahru|Malaysia|1.493|103.741|Asia/Kuala_Lumpur
Singapore|Singapore|1.352|103.820|Asia/Singapore
Bandar Seri Begawan|Brunei|4.903|114.940|Asia/Brunei
Jakarta|Indonesia|-6.208|106.846|Asia/Jakarta
Surabaya|Indonesia|-7.257|112.752|Asia/Jakarta
Bandung|Indonesia|-6.917|107.619|Asia/Jakarta
Manila|Philippines|14.600|120.984|Asia/Manila
Bangkok|Thailand|13.756|100.502|Asia/Bangkok
Hong Kong|China|22.320|114.169|Asia/Hong_Kong
Beijing|China|39.904|116.407|Asia/Shanghai
Seoul|South Korea|37.567|126.978|Asia/Seoul
Tokyo|Japan|35.676|139.650|Asia/Tokyo
Cairo|Egypt|30.044|31.236|Africa/Cairo
Alexandria|Egypt|31.200|29.919|Africa/Cairo
Khartoum|Sudan|15.501|32.560|Africa/Khartoum
Tripoli|Libya|32.887|13.191|Africa/Tripoli
Tunis|Tunisia|36.806|10.182|Africa/Tunis
Algiers|Algeria|36.754|3.059|Africa/Algiers
Casablanca|Morocco|33.573|-7.590|Africa/Casablanca
Rabat|Morocco|34.021|-6.842|Africa/Casablanca
Dakar|Senegal|14.717|-17.468|Africa/Dakar
Lagos|Nigeria|6.524|3.379|Africa/Lagos
Kano|Nigeria|12.002|8.592|Africa/Lagos
Abuja|Nigeria|9.077|7.399|Africa/Lagos
Accra|Ghana|5.604|-0.187|Africa/Accra
Addis Ababa|Ethiopia|9.030|38.740|Africa/Addis_Ababa
Mogadishu|Somalia|2.047|45.318|Africa/Mogadishu
Nairobi|Kenya|-1.292|36.822|Africa/Nairobi
Dar es Salaam|Tanzania|-6.792|39.208|Africa/Dar_es_Salaam
Kampala|Uganda|0.348|32.583|Africa/Kampala
Johannesburg|South Africa|-26.204|28.047|Africa/Johannesburg
Cape Town|South Africa|-33.925|18.424|Africa/Johannesburg
Durban|South Africa|-29.858|31.022|Africa/Johannesburg
Sydney|Australia|-33.869|151.209|Australia/Sydney
Melbourne|Australia|-37.814|144.963|Australia/Melbourne
Brisbane|Australia|-27.470|153.025|Australia/Brisbane
Perth|Australia|-31.952|115.861|Australia/Perth
Adelaide|Australia|-34.929|138.601|Australia/Adelaide
Auckland|New Zealand|-36.848|174.763|Pacific/Auckland
`

export type City = { name: string; country: string; lat: number; lon: number; tz: string }

export const CITIES: readonly City[] = LIST.trim()
  .split('\n')
  .map(line => {
    const [name = '', country = '', lat, lon, tz = ''] = line.split('|')
    return { name, country, lat: Number(lat), lon: Number(lon), tz }
  })

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

/** Cities matching what was typed; with nothing typed, those in the zone. */
export function findCities(query: string, tz: string, limit = 5): City[] {
  const q = plain(query)
  if (q === '') return CITIES.filter(c => c.tz === tz).slice(0, limit)
  const score = (c: City) => {
    const name = plain(c.name)
    return name === q ? 0 : name.startsWith(q) ? 1 : `${name}, ${plain(c.country)}`.includes(q) ? 2 : 9
  }
  return CITIES.map(c => ({ c, s: score(c) }))
    .filter(x => x.s < 9)
    .sort((a, b) => a.s - b.s)
    .slice(0, limit)
    .map(x => x.c)
}

/** Reads "43.59, -79.64", for a place that is not in the list. */
export function readCoordinates(text: string): { lat: number; lon: number } | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text)
  if (!m) return null
  const lat = Number(m[1])
  const lon = Number(m[2])
  return Math.abs(lat) <= 89 && Math.abs(lon) <= 180 ? { lat, lon } : null
}

/** The method most used in a country, as a starting choice only. */
export function usualMethod(country: string): string {
  const by: Record<string, string> = {
    Canada: 'isna',
    'United States': 'isna',
    'Saudi Arabia': 'makkah',
    Yemen: 'makkah',
    Egypt: 'egypt',
    Sudan: 'egypt',
    Pakistan: 'karachi',
    India: 'karachi',
    Bangladesh: 'karachi',
    Afghanistan: 'karachi',
    Malaysia: 'jakim',
    Brunei: 'jakim',
    Singapore: 'singapore',
    Indonesia: 'singapore',
    Turkey: 'turkey',
    'United Arab Emirates': 'dubai',
    Kuwait: 'kuwait',
    Qatar: 'qatar',
    France: 'france',
  }
  return by[country] ?? 'mwl'
}
