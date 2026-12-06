"use strict";

const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "src", "data", "advent-league", "advent-days.json");

function n(value, words = []) {
  const s = String(value);
  const dotted = s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const spaced = s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return [...new Set([s, dotted, spaced, ...words])];
}

function choice(index, text, options, correctAnswer, explanation, category) {
  return {
    index,
    type: "choice",
    text,
    category,
    timeLimitSec: 30,
    options: options.map((label, i) => ({ id: "abcd"[i], text: label })),
    correctAnswer,
    explanation,
  };
}

function q(index, text, acceptedAnswers, explanation, category = "Opće znanje") {
  const bonus = index === 10;
  return {
    index,
    type: "text",
    text,
    category: bonus ? "Bonus" : category,
    timeLimitSec: 30,
    options: [],
    acceptedAnswers,
    explanation,
    ...(bonus ? { bonus: true } : {}),
  };
}

const saint = [
  "Antoine de Saint-Exupéry",
  "Antoine de Saint-Exupery",
  "Antoine de Saint Exupery",
  "Saint-Exupéry",
  "Saint-Exupery",
  "Saint Exupery",
  "Exupéry",
  "Exupery",
];

const dostojevski = [
  "Fjodor Mihajlovič Dostojevski",
  "Fjodor Mihajlovic Dostojevski",
  "Fjodor Dostojevski",
  "Dostojevski",
  "Fyodor Dostoevsky",
  "F M Dostojevski",
];

const abba = [
  "Agnetha Fältskog i Anni-Frid Lyngstad",
  "Agnetha Faltskog i Anni-Frid Lyngstad",
  "Agnetha Faltskog i Anni Frid Lyngstad",
  "Agnetha Fältskog i Frida Lyngstad",
  "Agnetha Faltskog i Frida",
  "Agnetha i Anni-Frid",
  "Agnetha i Frida",
  "Faltskog i Lyngstad",
];

const days = {
  "2026-12-05": [
    q(0, "Koji je najveći ocean na Zemlji?", ["Tihi ocean", "Pacifik", "Pacifički ocean", "Pacific", "Tihi"], "Najveći ocean je Tihi ocean (Pacifik).", "Zemljopis"),
    q(1, "Koji je glavni grad Australije?", ["Canberra", "Kanbera"], "Glavni grad Australije je Canberra.", "Zemljopis"),
    q(2, "Tko je napisao „Malog princa”?", saint, "Malog princa napisao je Antoine de Saint-Exupéry.", "Književnost"),
    q(3, "Koji je kemijski simbol za zlato?", ["Au", "Aurum"], "Kemijski simbol za zlato je Au.", "Kemija"),
    q(4, "U kojem je bendu pjevao Freddie Mercury?", ["Queen"], "Freddie Mercury pjevao je u bendu Queen.", "Glazba"),
    q(5, "Koliko je 15 % od 200?", n(30, ["trideset"]), "15 % od 200 je 30.", "Matematika"),
    q(6, "Koji broj nedostaje u nizu: 2, 6, 12, 20, 30, __?", n(42, ["četrdeset dva", "cetrdeset dva"]), "Razlike rastu za 2: +4, +6, +8, +10, +12. Sljedeći broj je 42.", "Matematika"),
    q(7, "Koliko ukupno polja ima standardna šahovska ploča?", n(64, ["šezdeset četiri", "sezdeset cetiri"]), "Šahovska ploča ima 64 polja.", "Opće znanje"),
    q(8, "Koji plin biljke upijaju tijekom fotosinteze?", ["Ugljikov dioksid", "CO2", "CO₂", "ugljični dioksid", "ugljicni dioksid"], "Biljke tijekom fotosinteze upijaju ugljikov dioksid (CO₂).", "Biologija"),
    q(9, "Koji je glavni grad Portugala?", ["Lisabon", "Lisbon", "Lisboa"], "Glavni grad Portugala je Lisabon.", "Zemljopis"),
    q(10, "Bonus: Koliko mjeseci u godini ima barem 28 dana?", n(12, ["dvanaest", "svi", "svih 12", "svi mjeseci"]), "Svih 12 mjeseci ima barem 28 dana.", "Logika"),
  ],
  "2026-12-06": [
    q(0, "Koju državu često nazivaju „Zemljom izlazećeg sunca”?", ["Japan"], "Zemlja izlazećeg sunca je Japan.", "Zemljopis"),
    q(1, "Koja rijeka protječe kroz Osijek?", ["Drava", "Rijeka Drava"], "Kroz Osijek protječe Drava.", "Zemljopis"),
    q(2, "Kako se zove balet Čajkovskog u kojem se pojavljuje Orašar?", ["Orašar", "Orasar", "The Nutcracker", "Nutcracker"], "Balet se zove Orašar.", "Glazba"),
    choice(3, "Koji je najveći organ ljudskog tijela?", ["Jetra", "Koža", "Pluća", "Mozak"], "b", "Najveći organ ljudskog tijela je koža.", "Biologija"),
    choice(4, "S kojom je pjesmom švedska grupa ABBA nastupila na Eurosongu 1974. godine?", ["Waterloo", "Mamma Mia", "Super Trouper", "Dancing Queen"], "a", "ABBA je na Eurosongu 1974. nastupila s pjesmom Waterloo.", "Glazba"),
    q(5, "Koliko je 17 na kvadrat?", n(289, ["dvjesto osamdeset devet"]), "17 na kvadrat je 289.", "Matematika"),
    q(6, "Koji broj slijedi u nizu: 1, 1, 2, 3, 5, 8, __?", n(13, ["trinaest"]), "To je Fibonaccijev niz. Sljedeći broj je 13.", "Matematika"),
    q(7, "Koliko kostiju ima odrasla osoba (uobičajeno)?", n(206, ["dvjesto šest", "dvjesto sest"]), "Odrasla osoba obično ima 206 kostiju.", "Biologija"),
    q(8, "Koliko centimetara ima u jednom kilometru?", n(100000, ["100000 cm", "sto tisuća", "sto tisuca"]), "Jedan kilometar ima 100 000 centimetara.", "Matematika"),
    q(9, "Tko je naslikao Mona Lisu?", ["Leonardo da Vinci", "Da Vinci", "Leonardo"], "Mona Lisu naslikao je Leonardo da Vinci.", "Opće znanje"),
    q(10, "Bonus: Koji je jedini sisavac sposoban za aktivan let?", ["Šišmiš", "Sismis", "šišmiši", "sismisi"], "Jedini sisavac koji aktivno leti je šišmiš.", "Biologija"),
  ],
  "2026-12-07": [
    q(0, "Koja je najveća država na svijetu prema površini?", ["Rusija", "Russia", "Ruska Federacija"], "Najveća država po površini je Rusija.", "Zemljopis"),
    q(1, "Koji je službeni jezik Brazila?", ["Portugalski", "portugalski jezik"], "Službeni jezik Brazila je portugalski.", "Zemljopis"),
    q(2, "Koje more razdvaja Europu i Afriku?", ["Sredozemno more", "Sredozemlje", "Mediteran", "Mediteransko more"], "Europu i Afriku razdvaja Sredozemno more.", "Zemljopis"),
    q(3, "Koji je planet najbliži Suncu?", ["Merkur", "Mercury"], "Suncu je najbliži Merkur.", "Opće znanje"),
    q(4, "Tko izvodi album „21” i pjesmu „Rolling in the Deep”?", ["Adele"], "Album „21” i pjesmu „Rolling in the Deep” izvodi Adele.", "Glazba"),
    q(5, "Kako se zove proces kojim biljke uz pomoć svjetlosti stvaraju hranu?", ["Fotosinteza"], "Taj proces zove se fotosinteza.", "Biologija"),
    q(6, "Ako u utrci prestigneš osobu na drugom mjestu, na kojem si mjestu?", ["Na drugom mjestu", "Na drugom", "Drugo mjesto", "Drugo", "2", "2. mjesto", "Drugom mjestu"], "Prestigneš osobu na drugom mjestu i zauzmeš njezino, drugo mjesto.", "Logika"),
    q(7, "Koliko sekundi ima jedan dan?", n(86400, ["86400 sekundi", "86.400 sekundi", "osamdeset sest tisuca cetiristo", "osamdeset šest tisuća četiristo"]), "Dan ima 86 400 sekundi.", "Matematika"),
    q(8, "Na kojoj temperaturi se voda ledi pri standardnom atmosferskom tlaku?", ["0 °C", "0", "0 c", "0 celzija", "0 stupnjeva", "nula", "nula stupnjeva"], "Voda se ledi na 0 °C.", "Kemija"),
    q(9, "Koja je najveća pustinja na Zemlji prema površini?", ["Antarktička pustinja", "Antarktika", "Antarktik", "Antarkticka pustinja"], "Najveća pustinja po površini je Antarktička pustinja.", "Zemljopis"),
    q(10, "Bonus: Koji se kontinent nalazi na sve četiri Zemljine polutke?", ["Afrika"], "Na sve četiri polutke nalazi se Afrika.", "Zemljopis"),
  ],
  "2026-12-08": [
    q(0, "Koliko stranica ima pravilni šesterokut?", n(6, ["šest", "sest"]), "Pravilni šesterokut ima 6 stranica.", "Matematika"),
    q(1, "Koji je najtvrđi prirodni mineral na Mohsovoj ljestvici?", ["Dijamant"], "Najtvrđi prirodni mineral na Mohsovoj ljestvici je dijamant.", "Kemija"),
    q(2, "Kako se naziva strah od zatvorenih prostora?", ["Klaustrofobija"], "Strah od zatvorenih prostora naziva se klaustrofobija.", "Opće znanje"),
    q(3, "Tko je napisao roman „Zločin i kazna”?", dostojevski, "Roman je napisao Fjodor Mihajlovič Dostojevski.", "Književnost"),
    q(4, "Tko izvodi pjesmu „Shape of You”?", ["Ed Sheeran", "Edward Sheeran"], "Pjesmu „Shape of You” izvodi Ed Sheeran.", "Glazba"),
    q(5, "Koja je mjerna jedinica za električni otpor?", ["Om", "Ohm", "omi"], "Mjerna jedinica za električni otpor je om (Ω).", "Kemija"),
    q(6, "Otac ima četiri kćeri, a svaka kći ima jednog brata. Koliko ukupno djece ima otac?", n(5, ["pet"]), "Četiri kćeri i jedan zajednički brat — ukupno petero djece.", "Logika"),
    q(7, "Koliko tipki ima standardni klavir?", n(88, ["osamdeset osam"]), "Standardni klavir ima 88 tipki.", "Glazba"),
    q(8, "Koliko stranica ima trokut?", n(3, ["tri"]), "Trokut ima 3 stranice.", "Matematika"),
    q(9, "Koji je glavni grad Kanade?", ["Ottawa"], "Glavni grad Kanade je Ottawa.", "Zemljopis"),
    q(10, "Bonus: Tri kutije označene su „Jabuke”, „Naranče” i „Miješano”. Sve su oznake pogrešne. Smiješ izvući samo jedan plod iz jedne kutije. Iz koje kutije trebaš izvući plod da bi mogao ispravno označiti sve tri kutije?", ["Iz kutije označene Miješano", "Miješano", "Kutija Miješano", "Kutija označena Miješano", "Iz kutije miješano", "Mijesano", "Mjesano", "Mješano"], "Iz kutije označene „Miješano”. Budući da je oznaka pogrešna, u njoj su samo jabuke ili samo naranče; taj plod otkriva sadržaj, a preostale se kutije određuju logički.", "Logika"),
  ],
  "2026-12-09": [
    q(0, "Koja je službena valuta Švicarske?", ["Švicarski franak", "Svicarski franak", "CHF", "franak"], "Službena valuta Švicarske je švicarski franak.", "Zemljopis"),
    q(1, "U kojem se hrvatskom gradu nalaze Morske orgulje?", ["Zadar"], "Morske orgulje nalaze se u Zadru.", "Zemljopis"),
    q(2, "Kako se zove glavni lik romana „Don Quijote”?", ["Don Quijote", "Don Kihot", "Don Quixote", "Quijote", "Kihot"], "Glavni lik zove se Don Quijote.", "Književnost"),
    q(3, "Koji je kemijski simbol za natrij?", ["Na", "natrij"], "Kemijski simbol za natrij je Na.", "Kemija"),
    q(4, "Koji bend izvodi pjesmu „Bohemian Rhapsody”?", ["Queen"], "Pjesmu „Bohemian Rhapsody” izvodi Queen.", "Glazba"),
    q(5, "Koliko je 7 × 8 − 12?", n(44, ["četrdeset četiri", "cetrdeset cetiri"]), "7 × 8 − 12 = 44.", "Matematika"),
    q(6, "Pet strojeva napravi pet proizvoda za pet minuta. Koliko treba 100 strojeva da naprave 100 proizvoda?", ["5 minuta", "5 min", "pet minuta", "5", "pet"], "100 strojeva napravi 100 proizvoda za 5 minuta.", "Logika"),
    q(7, "Koliko slova ima hrvatska abeceda?", n(30, ["trideset"]), "Hrvatska abeceda ima 30 slova.", "Opće znanje"),
    q(8, "Tko je bio prvi čovjek koji je hodao Mjesecom?", ["Neil Armstrong", "Armstrong", "Nil Armstrong"], "Prvi čovjek na Mjesecu bio je Neil Armstrong.", "Opće znanje"),
    q(9, "Koja je kemijska formula vode?", ["H₂O", "H2O", "voda"], "Kemijska formula vode je H₂O.", "Kemija"),
    q(10, "Bonus: U kojem su gradu održane prve moderne Olimpijske igre 1896. godine?", ["Atena", "Athens"], "Prve moderne Olimpijske igre 1896. održane su u Ateni.", "Opće znanje"),
  ],
  "2026-12-10": [
    q(0, "Koji je najveći planet Sunčeva sustava?", ["Jupiter"], "Najveći planet Sunčeva sustava je Jupiter.", "Opće znanje"),
    q(1, "Koji je glavni grad Norveške?", ["Oslo"], "Glavni grad Norveške je Oslo.", "Zemljopis"),
    q(2, "Tko je napisao „Romea i Juliju”?", ["William Shakespeare", "Shakespeare", "Šekspir", "Sekspir", "Vilim Šekspir"], "Romea i Juliju napisao je William Shakespeare.", "Književnost"),
    q(3, "Koji je simbol za željezo u periodnom sustavu?", ["Fe", "željezo", "zelezo"], "Simbol za željezo je Fe.", "Kemija"),
    q(4, "Koja je pjevačica poznata po hitu „Bad Romance”?", ["Lady Gaga", "Gaga"], "Hit „Bad Romance” pjeva Lady Gaga.", "Glazba"),
    q(5, "Koliko je 9 × 7?", n(63, ["šezdeset tri", "sezdeset tri"]), "9 × 7 = 63.", "Matematika"),
    q(6, "Ako je danas srijeda, koji će dan biti za 10 dana?", ["Subota"], "Deset dana nakon srijede je subota.", "Logika"),
    q(7, "Koliko minuta ima 3 sata i 25 minuta?", n(205, ["dvjesto pet"]), "3 sata i 25 minuta imaju 205 minuta.", "Matematika"),
    q(8, "Koja životinja je poznata kao najveći kopneni sisavac?", ["Afrički slon", "slon", "African elephant"], "Najveći kopneni sisavac je afrički slon.", "Biologija"),
    q(9, "Koji je glavni grad Slovenije?", ["Ljubljana"], "Glavni grad Slovenije je Ljubljana.", "Zemljopis"),
    q(10, "Bonus: Koliko je ukupno igrača jedne nogometne momčadi na terenu na početku utakmice?", n(11, ["jedanaest", "11 igrača", "jedanaest igrača"]), "Na terenu je 11 igrača.", "Opće znanje"),
  ],
  "2026-12-11": [
    q(0, "Koji je ocean između Afrike, Azije i Australije?", ["Indijski ocean"], "To je Indijski ocean.", "Zemljopis"),
    q(1, "Koji je glavni grad Grčke?", ["Atena", "Athens"], "Glavni grad Grčke je Atena.", "Zemljopis"),
    q(2, "Tko je autor serijala knjiga o Harryju Potteru?", ["J. K. Rowling", "JK Rowling", "J.K. Rowling", "J K Rowling", "Joanne Rowling", "Rowling"], "Serijal o Harryju Potteru napisala je J. K. Rowling.", "Književnost"),
    q(3, "Koji je kemijski simbol za kisik?", ["O", "kisik"], "Kemijski simbol za kisik je O.", "Kemija"),
    q(4, "Koji je bend objavio pjesmu „Viva la Vida”?", ["Coldplay"], "Pjesmu „Viva la Vida” objavio je Coldplay.", "Glazba"),
    q(5, "Koliko je 144 podijeljeno s 12?", n(12, ["dvanaest"]), "144 podijeljeno s 12 je 12.", "Matematika"),
    q(6, "Nastavi niz: 3, 6, 12, 24, __?", n(48, ["četrdeset osam", "cetrdeset osam"]), "Svaki broj je dvostruko veći od prethodnog. Sljedeći je 48.", "Matematika"),
    q(7, "Koliko bridova ima kocka?", n(12, ["dvanaest"]), "Kocka ima 12 bridova.", "Matematika"),
    q(8, "Koja je najbrža kopnena životinja?", ["Gepard", "cheetah"], "Najbrža kopnena životinja je gepard.", "Biologija"),
    q(9, "Koji hrvatski grad se nalazi na ušću Neretve?", ["Ploče", "Ploce"], "Na ušću Neretve su Ploče.", "Zemljopis"),
    q(10, "Bonus: Koliko je ukupno kvadrata na šahovskoj ploči ako brojimo sve veličine kvadrata, od 1×1 do 8×8?", n(204, ["dvjesto četiri", "dvjesto cetiri"]), "Zbroj 1² + 2² + … + 8² je 204.", "Matematika"),
  ],
  "2026-12-12": [
    q(0, "Koja je najmanja država na svijetu prema površini?", ["Vatikan", "Vatikanska Država", "Vatikanski Grad", "Vatican", "Vatican City"], "Najmanja država po površini je Vatikan.", "Zemljopis"),
    q(1, "Koji je glavni grad Irske?", ["Dublin"], "Glavni grad Irske je Dublin.", "Zemljopis"),
    q(2, "Tko je napisao „Proces”?", ["Franz Kafka", "Kafka", "Franc Kafka"], "Proces je napisao Franz Kafka.", "Književnost"),
    q(3, "Koji je kemijski simbol za srebro?", ["Ag", "srebro"], "Kemijski simbol za srebro je Ag.", "Kemija"),
    q(4, "Tko izvodi pjesmu „Hips Don't Lie”?", ["Shakira"], "Pjesmu „Hips Don't Lie” izvodi Shakira.", "Glazba"),
    q(5, "Koliko je 25 % od 360?", n(90, ["devedeset"]), "25 % od 360 je 90.", "Matematika"),
    q(6, "Ako su svi ZOR-ovi MIP-ovi, a nijedan MIP nije LUN, može li neki ZOR biti LUN?", ["Ne", "Ne može", "Ne moze", "Ne može biti"], "Ne. Ako su svi ZOR-ovi MIP-ovi, a nijedan MIP nije LUN, nijedan ZOR ne može biti LUN.", "Logika"),
    q(7, "Koliko dana ima prijestupna godina?", n(366, ["tristo šezdeset šest", "tristo sezdeset sest"]), "Prijestupna godina ima 366 dana.", "Opće znanje"),
    q(8, "Koji je instrument imao Louis Armstrong kao svoj najpoznatiji instrument?", ["Truba", "trumpet"], "Louis Armstrong najpoznatiji je po trubi.", "Glazba"),
    q(9, "Koji je glavni grad Mađarske?", ["Budimpešta", "Budimpesta", "Budapest"], "Glavni grad Mađarske je Budimpešta.", "Zemljopis"),
    q(10, "Bonus: Koliko srca ima hobotnica?", n(3, ["tri", "tri srca"]), "Hobotnica ima 3 srca.", "Biologija"),
  ],
  "2026-12-13": [
    q(0, "Koja je najduža rijeka u Europi?", ["Volga"], "Najduža rijeka u Europi je Volga.", "Zemljopis"),
    q(1, "Koji je glavni grad Islanda?", ["Reykjavík", "Reykjavik", "Rejkjavik", "Rejkjavík"], "Glavni grad Islanda je Reykjavík.", "Zemljopis"),
    q(2, "Tko je napisao roman „1984.”?", ["George Orwell", "Orwell"], "Roman „1984.” napisao je George Orwell.", "Književnost"),
    q(3, "Koji je kemijski simbol za kalcij?", ["Ca", "kalcij"], "Kemijski simbol za kalcij je Ca.", "Kemija"),
    q(4, "Koja je pjevačica objavila album „Lemonade”?", ["Beyoncé", "Beyonce"], "Album „Lemonade” objavila je Beyoncé.", "Glazba"),
    q(5, "Koliko je √169?", n(13, ["trinaest"]), "√169 = 13.", "Matematika"),
    q(6, "Tri mačke ulove tri miša za tri minute. Koliko bi 100 mačaka ulovilo 100 miševa, istim tempom?", ["3 minute", "3 minuta", "tri minute", "tri minuta", "3", "tri"], "Istim tempom 100 mačaka ulovi 100 miševa za 3 minute.", "Logika"),
    q(7, "Koliko stupnjeva ima pravi kut?", n(90, ["devedeset", "90 stupnjeva", "devedeset stupnjeva"]), "Pravi kut ima 90 stupnjeva.", "Matematika"),
    q(8, "Koja je najveća životinja koja danas živi na Zemlji?", ["Plavi kit"], "Najveća živuća životinja je plavi kit.", "Biologija"),
    q(9, "Koji je hrvatski otok poznat po plaži Zlatni rat?", ["Brač", "Brac", "otok Brač"], "Plaža Zlatni rat nalazi se na Braču.", "Zemljopis"),
    q(10, "Bonus: Koliko je ukupno polja na ploči za igru go standardne veličine 19×19?", n(361, ["tristo šezdeset jedan", "tristo sezdeset jedan"]), "Ploča 19×19 ima 361 polje.", "Matematika"),
  ],
  "2026-12-14": [
    q(0, "Koji je planet poznat kao Crveni planet?", ["Mars"], "Crveni planet je Mars.", "Opće znanje"),
    q(1, "Koji je glavni grad Španjolske?", ["Madrid"], "Glavni grad Španjolske je Madrid.", "Zemljopis"),
    q(2, "Tko je autor „Malog princa”?", saint, "Malog princa napisao je Antoine de Saint-Exupéry.", "Književnost"),
    q(3, "Koji je kemijski simbol za ugljik?", ["C", "ugljik"], "Kemijski simbol za ugljik je C.", "Kemija"),
    q(4, "Koji je glazbenik poznat kao „Kralj rock and rolla”?", ["Elvis Presley", "Elvis"], "Kralj rock and rolla je Elvis Presley.", "Glazba"),
    q(5, "Koliko je 18 × 6?", n(108, ["sto osam"]), "18 × 6 = 108.", "Matematika"),
    q(6, "Nastavi niz: 1, 4, 9, 16, 25, __?", n(36, ["trideset šest", "trideset sest"]), "To su kvadrati: 1, 4, 9, 16, 25, 36.", "Matematika"),
    q(7, "Koliko igrača jedne odbojkaške momčadi istodobno igra na terenu?", n(6, ["šest", "sest", "6 igrača"]), "Na odbojkaškom terenu igra 6 igrača.", "Opće znanje"),
    q(8, "Koliko centimetara ima jedan metar?", n(100, ["sto", "100 centimetara", "sto centimetara"]), "Jedan metar ima 100 centimetara.", "Matematika"),
    q(9, "Koji je glavni grad Češke?", ["Prag", "Praha", "Prague"], "Glavni grad Češke je Prag.", "Zemljopis"),
    q(10, "Bonus: Koliko se puta kazaljke na satu poklope tijekom 12 sati?", n(11, ["jedanaest", "11 puta", "jedanaest puta"]), "Kazaljke se tijekom 12 sati poklope 11 puta.", "Logika"),
  ],
};

const data = JSON.parse(fs.readFileSync(file, "utf8"));
let updated = 0;
for (const day of data.days) {
  if (!days[day.dayKey]) continue;
  day.questions = days[day.dayKey];
  updated += 1;
}
fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
console.log("updated", updated, "days");
