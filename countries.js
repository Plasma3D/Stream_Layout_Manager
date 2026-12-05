// ISO 3166-1 alpha-2 codes (+ UK nations) used for player flags (flag images: flagcdn.com)
window.COUNTRIES = ('ad Andorra|ae United Arab Emirates|af Afghanistan|ag Antigua and Barbuda|al Albania|am Armenia|ao Angola|ar Argentina|at Austria|au Australia|' +
'az Azerbaijan|ba Bosnia and Herzegovina|bb Barbados|bd Bangladesh|be Belgium|bf Burkina Faso|bg Bulgaria|bh Bahrain|bi Burundi|bj Benin|bn Brunei|bo Bolivia|' +
'br Brazil|bs Bahamas|bt Bhutan|bw Botswana|by Belarus|bz Belize|ca Canada|cd DR Congo|cf Central African Republic|cg Congo|ch Switzerland|ci Ivory Coast|cl Chile|' +
'cm Cameroon|cn China|co Colombia|cr Costa Rica|cu Cuba|cv Cape Verde|cy Cyprus|cz Czechia|de Germany|dj Djibouti|dk Denmark|dm Dominica|do Dominican Republic|' +
'dz Algeria|ec Ecuador|ee Estonia|eg Egypt|er Eritrea|es Spain|et Ethiopia|fi Finland|fj Fiji|fm Micronesia|fr France|ga Gabon|gb United Kingdom|gb-eng England|' +
'gb-sct Scotland|gb-wls Wales|gb-nir Northern Ireland|gd Grenada|ge Georgia|gh Ghana|gm Gambia|gn Guinea|gq Equatorial Guinea|gr Greece|gt Guatemala|gu Guam|' +
'gw Guinea-Bissau|gy Guyana|hk Hong Kong|hn Honduras|hr Croatia|ht Haiti|hu Hungary|id Indonesia|ie Ireland|il Israel|in India|iq Iraq|ir Iran|is Iceland|it Italy|' +
'jm Jamaica|jo Jordan|jp Japan|ke Kenya|kg Kyrgyzstan|kh Cambodia|ki Kiribati|km Comoros|kn Saint Kitts and Nevis|kp North Korea|kr South Korea|kw Kuwait|' +
'kz Kazakhstan|la Laos|lb Lebanon|lc Saint Lucia|li Liechtenstein|lk Sri Lanka|lr Liberia|ls Lesotho|lt Lithuania|lu Luxembourg|lv Latvia|ly Libya|ma Morocco|' +
'mc Monaco|md Moldova|me Montenegro|mg Madagascar|mh Marshall Islands|mk North Macedonia|ml Mali|mm Myanmar|mn Mongolia|mo Macau|mr Mauritania|mt Malta|' +
'mu Mauritius|mv Maldives|mw Malawi|mx Mexico|my Malaysia|mz Mozambique|na Namibia|ne Niger|ng Nigeria|ni Nicaragua|nl Netherlands|no Norway|np Nepal|nr Nauru|' +
'nz New Zealand|om Oman|pa Panama|pe Peru|pg Papua New Guinea|ph Philippines|pk Pakistan|pl Poland|pr Puerto Rico|ps Palestine|pt Portugal|pw Palau|py Paraguay|' +
'qa Qatar|ro Romania|rs Serbia|ru Russia|rw Rwanda|sa Saudi Arabia|sb Solomon Islands|sc Seychelles|sd Sudan|se Sweden|sg Singapore|si Slovenia|sk Slovakia|' +
'sl Sierra Leone|sm San Marino|sn Senegal|so Somalia|sr Suriname|ss South Sudan|st Sao Tome and Principe|sv El Salvador|sy Syria|sz Eswatini|td Chad|tg Togo|' +
'th Thailand|tj Tajikistan|tl Timor-Leste|tm Turkmenistan|tn Tunisia|to Tonga|tr Turkey|tt Trinidad and Tobago|tv Tuvalu|tw Taiwan|tz Tanzania|ua Ukraine|' +
'ug Uganda|us United States|uy Uruguay|uz Uzbekistan|va Vatican City|vc Saint Vincent and the Grenadines|ve Venezuela|vn Vietnam|vu Vanuatu|ws Samoa|xk Kosovo|' +
'ye Yemen|za South Africa|zm Zambia|zw Zimbabwe')
  .split('|').map(s => { const i = s.indexOf(' '); return { code: s.slice(0, i), name: s.slice(i + 1) }; })
  .sort((a, b) => a.name.localeCompare(b.name));
