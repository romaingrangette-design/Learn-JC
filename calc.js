/* Calculs des simulateurs (règles au 22 décembre 2026). Fonctions pures, testables hors navigateur. */
(function (root) {
  "use strict";
  const R = {
    PS_STD: 0.186, PS_AV: 0.172, IR_PFU: 0.128, PFU: 0.314, PFU_LOGEMENT: 0.30,
    AV_ABATT_SEUL: 4600, AV_ABATT_COUPLE: 9200, AV_TAUX_8ANS: 0.075, AV_SEUIL_VERS: 150000,
    AV_990I_ABATT: 152500, AV_990I_SEUIL: 700000, AV_757B_ABATT: 30500,
    HCSF: 0.35, PER_MIN: 4710, PER_MAX: 37680
  };
  const round2 = x => Math.round(x * 100) / 100;

  /* Barèmes de droits de mutation à titre gratuit */
  const BAREMES = {
    direct: [[8072, .05], [12109, .10], [15932, .15], [552324, .20], [902838, .30], [1805677, .40], [Infinity, .45]],
    epoux: [[8072, .05], [15932, .10], [31865, .15], [552324, .20], [902838, .30], [1805677, .40], [Infinity, .45]],
    fratrie: [[24430, .35], [Infinity, .45]],
    neveu: [[Infinity, .55]],
    autre: [[Infinity, .60]]
  };
  function bareme(base, tranches) {
    let reste = Math.max(0, base), bas = 0, total = 0;
    for (const [haut, taux] of tranches) {
      if (reste <= 0) break;
      const part = Math.min(reste, haut - bas);
      total += part * taux; reste -= part; bas = haut;
    }
    return total;
  }
  /* Détail tranche par tranche : [[de, à, taux, montant taxé, droits]] */
  function baremeDetail(base, tranches) {
    let reste = Math.max(0, base), bas = 0; const out = [];
    for (const [haut, taux] of tranches) {
      if (reste <= 0) break;
      const part = Math.min(reste, haut - bas);
      out.push([bas, bas + part, taux, part, round2(part * taux)]); reste -= part; bas = haut;
    }
    return out;
  }
  /* liens : enfant, petitenfant (donation), conjoint_don, conjoint_succ, fratrie, neveu, autre */
  const LIENS = {
    enfant: {abatt: 100000, bar: "direct"},
    petitenfant: {abatt: 31865, bar: "direct"},
    conjoint_don: {abatt: 80724, bar: "epoux"},
    conjoint_succ: {exonere: true},
    fratrie: {abatt: 15932, bar: "fratrie"},
    neveu: {abatt: 7967, bar: "neveu"},
    autre: {abatt: 1594, bar: "autre"}
  };
  function droits(montant, lien, opts) {
    opts = opts || {};
    const L = LIENS[lien];
    if (!L) throw new Error("lien inconnu");
    if (L.exonere) return {abattement: 0, base: 0, droits: 0, exonere: true};
    let abatt = Math.max(0, L.abatt - (opts.dejaUtilise || 0));
    if (opts.handicap) abatt += 159325;
    if (opts.donFamilial && (lien === "enfant" || lien === "petitenfant")) abatt += 31865;
    const base = Math.max(0, montant - abatt);
    return {abattement: abatt, base, droits: round2(bareme(base, BAREMES[L.bar])), detail: baremeDetail(base, BAREMES[L.bar]), abattBase: L.abatt};
  }

  /* Assurance vie au décès, pour UN bénéficiaire */
  function avDeces(o) {
    // o.capitalAvant70 : capital reçu par ce bénéficiaire au titre des primes versées avant 70 ans
    // o.primesApres70Total : primes versées après 70 ans (tous bénéficiaires), o.partApres70 : part de ce bénéficiaire (0-1)
    if (o.conjoint) return {taxe990I: 0, base990I: 0, reintegre757B: 0, exonere: true};
    const base = Math.max(0, (o.capitalAvant70 || 0) - R.AV_990I_ABATT);
    const taxe = Math.min(base, R.AV_990I_SEUIL) * 0.20 + Math.max(0, base - R.AV_990I_SEUIL) * 0.3125;
    const reint = Math.max(0, (o.primesApres70Total || 0) - R.AV_757B_ABATT) * (o.partApres70 === undefined ? 1 : o.partApres70);
    return {base990I: base, taxe990I: round2(taxe), reintegre757B: round2(reint)};
  }

  /* Rachat d'assurance vie */
  function avRachat(o) {
    const valeur = o.valeur, gainsTot = o.gains, rachat = Math.min(o.rachat, o.valeur);
    if (!(valeur > 0)) return null;
    const partGains = rachat * gainsTot / valeur;
    let ir;
    if (!o.plus8ans) ir = partGains * R.IR_PFU;
    else {
      const abatt = o.couple ? R.AV_ABATT_COUPLE : R.AV_ABATT_SEUL;
      const taxable = Math.max(0, partGains - abatt);
      const vers = o.versementsNets || 0;
      const ratio75 = vers <= R.AV_SEUIL_VERS ? 1 : R.AV_SEUIL_VERS / vers;
      ir = taxable * ratio75 * R.AV_TAUX_8ANS + taxable * (1 - ratio75) * R.IR_PFU;
    }
    const ps = o.psDejaPayes ? 0 : partGains * R.PS_AV;
    return {partGains: round2(partGains), ir: round2(ir), ps: round2(ps), net: round2(rachat - ir - ps)};
  }

  /* Placements réglementés et bancaires sur n années (intérêts capitalisés annuellement) */
  const PRODUITS = {
    livretA: {nom: "Livret A", taux: 1.7, fisc: 0},
    ldds: {nom: "LDDS", taux: 1.7, fisc: 0},
    lep: {nom: "LEP", taux: 2.5, fisc: 0},
    cel: {nom: "CEL", taux: 1.25, fisc: R.PFU_LOGEMENT},
    pel2026: {nom: "PEL ouvert en 2026", taux: 2, fisc: R.PFU_LOGEMENT},
    superlivret: {nom: "Livret bancaire", taux: null, fisc: R.PFU}
  };
  function placement(o) {
    const p = PRODUITS[o.produit];
    const taux = (p.taux === null ? o.taux : p.taux) / 100;
    let cap = o.montant, brut = 0, net = 0;
    for (let i = 0; i < o.annees; i++) {
      const it = cap * taux; brut += it; const n = it * (1 - p.fisc); net += n; cap += n;
    }
    return {brut: round2(brut), net: round2(net), final: round2(cap), fisc: p.fisc};
  }

  /* Règle des quinzaines du Livret A. Dates ISO AAAA-MM-JJ */
  function quinzaineIndex(y, m, d) { return (y * 12 + (m - 1)) * 2 + (d >= 16 ? 1 : 0); }
  function quinzaines(depot, retrait) {
    const [y1, m1, d1] = depot.split("-").map(Number), [y2, m2, d2] = retrait.split("-").map(Number);
    const debut = quinzaineIndex(y1, m1, d1) + 1;      // rapporte à partir de la quinzaine suivante
    const fin = quinzaineIndex(y2, m2, d2);             // ne rapporte plus dès la quinzaine du retrait
    return Math.max(0, fin - debut);
  }
  function interetsQuinzaines(montant, taux, depot, retrait) {
    const n = quinzaines(depot, retrait);
    return {quinzaines: n, interets: round2(montant * taux / 100 * n / 24)};
  }

  /* Capacité d'emprunt HCSF */
  function capacite(o) {
    const mensMax = Math.max(0, o.revenus * R.HCSF - (o.autresCredits || 0));
    const n = o.annees * 12, r = o.taux / 100 / 12, ta = (o.tauxAssurance || 0) / 100 / 12;
    const facteur = (r === 0 ? 1 / n : r / (1 - Math.pow(1 + r, -n))) + ta;
    const capital = mensMax / facteur;
    const actuel = o.revenus > 0 ? (o.autresCredits || 0) / o.revenus : 0;
    return {mensualiteMax: round2(mensMax), capital: Math.floor(capital / 100) * 100, endettementActuel: round2(actuel * 100)};
  }
  function mensualite(capital, tauxAnnuel, annees) {
    const n = annees * 12, r = tauxAnnuel / 100 / 12;
    return round2(r === 0 ? capital / n : capital * r / (1 - Math.pow(1 + r, -n)));
  }

  /* PER */
  function per(o) {
    const plafond = Math.min(R.PER_MAX, Math.max(R.PER_MIN, (o.revenusPro || 0) * 0.10));
    const deductible = o.age >= 70 ? 0 : Math.min(o.versement, plafond + (o.reports || 0));
    return {plafond: round2(plafond), deductible: round2(deductible), economie: round2(deductible * o.tmi / 100)};
  }

  /* Bonus-malus */
  const tronc = x => Math.floor(x * 100 + 1e-9) / 100;
  function bonusMalus(o) {
    let c = o.coef;
    for (let i = 0; i < (o.anneesSans || 0); i++) c = Math.max(0.5, tronc(c * 0.95));
    if ((o.responsables || 0) + (o.partages || 0) > 0) {
      c = c * Math.pow(1.25, o.responsables || 0) * Math.pow(1.125, o.partages || 0);
      c = Math.min(3.5, tronc(c));
    }
    return round2(c);
  }

  /* Indemnités de remboursement anticipé (crédit immobilier) */
  /* Indemnité de remboursement anticipé (crédit immobilier) : 6 mois d'intérêts sur la somme remboursée,
     plafonnés à 3 % du capital restant dû avant le remboursement */
  function ira(capitalRembourse, tauxAnnuel, crdAvant) {
    const crd = crdAvant > 0 ? crdAvant : capitalRembourse;
    const sixMois = capitalRembourse * tauxAnnuel / 100 / 2, trois = crd * 0.03;
    return {sixMois: round2(sixMois), troisPourcent: round2(trois), ira: round2(Math.min(sixMois, trois))};
  }


  /* Barème de l'usufruit (art. 669 CGI) : valeur de l'usufruit selon l'âge de l'usufruitier */
  function usufruit(age) {
    const t = [[21, .9], [31, .8], [41, .7], [51, .6], [61, .5], [71, .4], [81, .3], [91, .2]];
    for (const [a, v] of t) if (age < a) return v;
    return 0.1;
  }
  const QD = n => n <= 0 ? 1 : n === 1 ? 1 / 2 : n === 2 ? 1 / 3 : 1 / 4;

  /* Simulation complète d'une succession.
     o.situation : seul | marie | pacs | concubin
     o.biens : [{type, montant, commun}]  (commun = détenu à deux : 50 % au défunt)
     o.dettes : dettes du défunt (hors prêts couverts par l'assurance emprunteur)
     o.enfants, o.enfantsCommuns, o.ageConjoint, o.option (quart | usufruit | qd | quart_us), o.testament (partenaire ou concubin)
     o.parents (0-2), o.freres, o.donations (par enfant, < 15 ans), o.rpOccupee
     o.av : {avant70, apres70, benef: conjoint | enfants | aucun} */
  function succession(o) {
    const couple = o.situation !== "seul", n = Math.max(0, Math.floor(o.enfants || 0));
    const lignes = []; let brut = 0, abattRP = 0;
    for (const b of (o.biens || [])) {
      const m = Math.max(0, b.montant || 0); if (!m) continue;
      const part = couple && b.commun ? 0.5 : 1; let v = m * part, ab = 0;
      if (b.type === "rp" && o.rpOccupee) { ab = v * 0.2; abattRP += ab; }
      lignes.push({type: b.type, montant: m, part, valeur: v, abattRP: ab}); brut += v - ab;
    }
    const OBS = 1500, dettes = Math.max(0, o.dettes || 0);
    const net = Math.max(0, brut - dettes - OBS);
    const h = []; // héritiers : {qui, nb, lien, fraction (valeur taxable), pp, us, np, texte}
    let regle = "", option = o.option;
    const u = usufruit(o.ageConjoint || 70);
    if (n > 0) {
      if (o.situation === "marie") {
        if (option === "usufruit" && !o.enfantsCommuns) option = "quart";
        if (option === "usufruit") { h.push({qui: "conjoint", nb: 1, lien: "conjoint", frac: u, desc: "100 % en usufruit"}); h.push({qui: "enfant", nb: n, lien: "enfant", frac: (1 - u) / n, desc: "nue-propriété, 1/" + n + " chacun"}); regle = "usufruit"; }
        else if (option === "qd") { const q = QD(n); h.push({qui: "conjoint", nb: 1, lien: "conjoint", frac: q, desc: "quotité disponible en pleine propriété"}); h.push({qui: "enfant", nb: n, lien: "enfant", frac: (1 - q) / n, desc: "le reste à parts égales"}); regle = "qd"; }
        else if (option === "quart_us") { h.push({qui: "conjoint", nb: 1, lien: "conjoint", frac: 0.25 + 0.75 * u, desc: "1/4 en pleine propriété + 3/4 en usufruit"}); h.push({qui: "enfant", nb: n, lien: "enfant", frac: 0.75 * (1 - u) / n, desc: "nue-propriété des 3/4"}); regle = "quart_us"; }
        else { h.push({qui: "conjoint", nb: 1, lien: "conjoint", frac: 0.25, desc: "1/4 en pleine propriété"}); h.push({qui: "enfant", nb: n, lien: "enfant", frac: 0.75 / n, desc: "3/4 à parts égales"}); regle = "quart"; }
      } else if ((o.situation === "pacs" || o.situation === "concubin") && o.testament) {
        const q = QD(n); h.push({qui: o.situation === "pacs" ? "partenaire" : "concubin", nb: 1, lien: o.situation === "pacs" ? "conjoint" : "autre", frac: q, desc: "quotité disponible par testament"}); h.push({qui: "enfant", nb: n, lien: "enfant", frac: (1 - q) / n, desc: "la réserve à parts égales"}); regle = "testament";
      } else { h.push({qui: "enfant", nb: n, lien: "enfant", frac: 1 / n, desc: "tout, à parts égales"}); regle = "enfants"; }
    } else {
      const p = Math.min(2, Math.max(0, Math.floor(o.parents || 0))), f = Math.max(0, Math.floor(o.freres || 0));
      if (o.situation === "marie") {
        if (option === "qd" || p === 0) { h.push({qui: "conjoint", nb: 1, lien: "conjoint", frac: 1, desc: "tout"}); regle = p ? "ddv0" : "conjoint0"; }
        else { h.push({qui: "conjoint", nb: 1, lien: "conjoint", frac: 1 - p / 4, desc: (p === 2 ? "1/2" : "3/4") + " en pleine propriété"}); h.push({qui: "parent", nb: p, lien: "enfant", frac: 0.25, desc: "1/4 chacun"}); regle = "parents_conjoint"; }
      } else if ((o.situation === "pacs" || o.situation === "concubin") && o.testament) {
        h.push({qui: o.situation === "pacs" ? "partenaire" : "concubin", nb: 1, lien: o.situation === "pacs" ? "conjoint" : "autre", frac: 1, desc: "tout, par testament"}); regle = "testament0";
      } else if (f > 0) {
        if (p) h.push({qui: "parent", nb: p, lien: "enfant", frac: 0.25, desc: "1/4 chacun"});
        h.push({qui: "frere", nb: f, lien: "fratrie", frac: (1 - p / 4) / f, desc: (p === 2 ? "1/2" : p === 1 ? "3/4" : "tout") + " à partager"}); regle = "fratrie";
      } else if (p > 0) { h.push({qui: "parent", nb: p, lien: "enfant", frac: 1 / p, desc: p === 2 ? "1/2 chacun" : "tout (ou la moitié si des grands-parents de l'autre côté sont en vie)"}); regle = "parents"; }
      else return {erreur: "Sans enfant, conjoint, parents ni frères et sœurs, les héritiers sont plus éloignés (neveux, oncles, cousins) : ce cas n'est pas géré ici."};
    }
    // Assurance vie
    const av = o.av || {}, avant = Math.max(0, av.avant70 || 0), apres = Math.max(0, av.apres70 || 0);
    let benefAV = av.benef;
    if (benefAV === "enfants" && n === 0) benefAV = "aucun";
    const reint757 = Math.max(0, apres - R.AV_757B_ABATT);
    for (const x of h) {
      x.valeur = round2(net * x.frac); x.av990 = 0; x.avCapital = 0; x.av757 = 0; x.taxe990 = 0;
      const conj = x.lien === "conjoint";
      if (benefAV === "enfants" && x.qui === "enfant") { x.avCapital = avant / n; x.av757 = reint757 / n; }
      if (benefAV === "conjoint" && (x.qui === "conjoint" || x.qui === "partenaire")) { x.avCapital = avant; x.av757 = reint757; }
      if (x.avCapital && !conj) { const d = avDeces({capitalAvant70: x.avCapital}); x.taxe990 = d.taxe990I; x.base990 = d.base990I; }
      if (conj) { x.droits = 0; x.base = 0; x.abattement = 0; x.detail = []; }
      else { const d = droits(x.valeur + x.av757, x.lien, {dejaUtilise: x.qui === "enfant" ? (o.donations || 0) : 0}); Object.assign(x, {droits: d.droits, base: d.base, abattement: d.abattement, detail: d.detail}); }
      x.total = round2(x.droits + x.taxe990);
      x.recu = round2(x.valeur + x.avCapital + (benefAV === "enfants" && x.qui === "enfant" ? apres / n : benefAV === "conjoint" && conj ? apres : 0));
      x.netRecu = round2(x.recu - x.total);
    }
    const totalDroits = round2(h.reduce((s, x) => s + x.total * x.nb, 0));
    return {lignes, brut: round2(brut), abattRP: round2(abattRP), dettes, obseques: OBS, net: round2(net), heritiers: h, regle, option, usufruitPct: u, totalDroits, benefAV};
  }

  /* ===== Outils v3 ===== */
  /* Frais de notaire (règles 2026). Émoluments : art. A444-91 C. com. ; DMTO : LF 2025 art. 116 (départements à 5 %, primo-accédants exclus de la hausse). */
  const EMOL = [[6500, .03870], [17000, .01596], [60000, .01064], [Infinity, .00799]];
  function notaire(o) {
    const prix = Math.max(0, o.prix || 0), meubles = Math.min(prix, Math.max(0, o.meubles || 0)), base = prix - meubles;
    let tauxDroits;
    if (o.neuf) tauxDroits = 0.00715;
    else tauxDroits = (o.dep45 || o.primo) ? 0.0580665 : 0.063185;
    const droits = base * tauxDroits;
    const emolHT = bareme(base, EMOL), emol = emolHT * 1.2;
    const csi = Math.max(15, base * 0.001), debours = o.debours === undefined ? 1200 : o.debours;
    const total = droits + emol + csi + debours;
    return {base, tauxDroits, droits: round2(droits), emolHT: round2(emolHT), emolTVA: round2(emolHT * 0.2), emol: round2(emol), emolDetail: baremeDetail(base, EMOL), csi: round2(csi), debours: round2(debours), total: round2(total), pct: prix ? round2(total / prix * 100) : 0};
  }
  /* Tableau d'amortissement (mensualités constantes) */
  function amortissement(capital, tauxAnnuel, annees, tauxAss, assSurCRD) {
    const n = Math.round(annees * 12), r = tauxAnnuel / 100 / 12, M = r === 0 ? capital / n : capital * r / (1 - Math.pow(1 + r, -n));
    let crd = capital, ans = [], cur = {annee: 1, interets: 0, capital: 0, assurance: 0}, totI = 0, totA = 0;
    for (let m = 1; m <= n; m++) {
      const i = crd * r, c = M - i, a = assSurCRD ? crd * (tauxAss || 0) / 100 / 12 : capital * (tauxAss || 0) / 100 / 12;
      crd = Math.max(0, crd - c); cur.interets += i; cur.capital += c; cur.assurance += a; totI += i; totA += a;
      if (m % 12 === 0 || m === n) { cur.crd = crd; ans.push(Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, k === "annee" ? v : round2(v)]))); cur = {annee: cur.annee + 1, interets: 0, capital: 0, assurance: 0}; }
    }
    return {mensualite: round2(M), mensAss: round2(assSurCRD ? capital * (tauxAss || 0) / 1200 : capital * (tauxAss || 0) / 1200), interets: round2(totI), assurance: round2(totA), cout: round2(totI + totA), annees: ans};
  }
  /* Budget d'achat : prix maximum du logement */
  function budgetAchat(o) {
    const cap = capacite(o), pret = o.pretSouhaite > 0 ? Math.min(o.pretSouhaite, cap.capital) : cap.capital;
    const garantie = pret * (o.tauxGarantie || 0) / 100, dispo = pret + (o.apport || 0) - garantie - (o.fraisDossier || 0);
    let lo = 0, hi = dispo;
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (mid + notaire({prix: mid, neuf: o.neuf, primo: o.primo, dep45: o.dep45, debours: o.debours}).total <= dispo) lo = mid; else hi = mid; }
    const prix = Math.floor(lo / 1000) * 1000, nt = notaire({prix, neuf: o.neuf, primo: o.primo, dep45: o.dep45, debours: o.debours});
    return {cap, pret, garantie: round2(garantie), dispo: round2(dispo), prix, notaire: nt, marge: round2(dispo - prix - nt.total)};
  }
  /* Épargne régulière, intérêts capitalisés chaque mois */
  function epargne(o) {
    const n = Math.round(o.annees * 12), r = Math.pow(1 + (o.taux || 0) / 100, 1 / 12) - 1;
    let cap = o.initial || 0, verse = o.initial || 0; const ans = [];
    for (let m = 1; m <= n; m++) { cap = cap * (1 + r) + (o.mensuel || 0); verse += (o.mensuel || 0); if (m % 12 === 0) ans.push({annee: m / 12, verse: round2(verse), capital: round2(cap)}); }
    return {capital: round2(cap), verse: round2(verse), gains: round2(cap - verse), annees: ans, tauxMensuel: r};
  }
  function objectifEpargne(o) {
    const n = Math.round(o.annees * 12), r = Math.pow(1 + (o.taux || 0) / 100, 1 / 12) - 1, f = Math.pow(1 + r, n);
    const futInit = (o.initial || 0) * f, reste = o.objectif - futInit;
    const mensuel = reste <= 0 ? 0 : (r === 0 ? reste / n : reste * r / (f - 1));
    return {mensuel: Math.ceil(mensuel), futInit: round2(futInit), reste: round2(reste), n};
  }
  /* Impôt sur le revenu 2026 (revenus 2025) */
  const IR = {tranches: [[11600, 0], [29579, .11], [84577, .30], [181917, .41], [Infinity, .45]], plafondDemiPart: 1807, decoteSeul: 897, decoteCouple: 1483, decoteTaux: .4525};
  function partsFiscales(couple, enfants) { let p = couple ? 2 : 1; for (let i = 1; i <= enfants; i++) p += i <= 2 ? .5 : 1; return p; }
  function impotRevenu(o) {
    const base = o.couple ? 2 : 1, parts = partsFiscales(o.couple, o.enfants || 0), R0 = Math.max(0, o.revenu);
    const brutParts = bareme(R0 / parts, IR.tranches) * parts, brutBase = bareme(R0 / base, IR.tranches) * base;
    const demi = (parts - base) * 2, avantage = brutBase - brutParts, plafond = demi * IR.plafondDemiPart;
    const plafonne = avantage > plafond, apresQF = plafonne ? brutBase - plafond : brutParts;
    const dPlaf = o.couple ? IR.decoteCouple : IR.decoteSeul, seuil = dPlaf / IR.decoteTaux;
    const decote = apresQF > 0 && apresQF < seuil ? Math.min(apresQF, dPlaf - IR.decoteTaux * apresQF) : 0;
    let net = Math.max(0, apresQF - decote); if (net < 61) net = 0;
    const q = R0 / parts; let tmi = 0; for (const [lim, t] of IR.tranches) { tmi = t; if (q <= lim) break; }
    return {parts, quotient: round2(q), detail: baremeDetail(q, IR.tranches), brutParts: Math.round(brutParts), brutBase: Math.round(brutBase), avantage: Math.round(avantage), plafond, plafonne, apresQF: Math.round(apresQF), decote: Math.round(decote), net: Math.round(net), tmi: tmi * 100, tauxMoyen: R0 ? round2(net / R0 * 100) : 0};
  }
  /* Fiscalité d'un gain selon l'enveloppe */
  function enveloppes(o) {
    const G = Math.max(0, o.gain), ab = o.couple ? R.AV_ABATT_COUPLE : R.AV_ABATT_SEUL;
    const L = [
      {id: "livret", nom: "Livret A, LDDS, LEP", impot: 0, detail: "Aucun impôt ni prélèvement social"},
      {id: "pea5", nom: "PEA de plus de 5 ans", impot: G * R.PS_STD, detail: "Pas d'impôt, seulement 18,6 % de prélèvements sociaux"},
      {id: "av8", nom: "Assurance vie de plus de 8 ans", impot: Math.max(0, G - ab) * R.AV_TAUX_8ANS + G * R.PS_AV, detail: "Abattement de " + ab.toLocaleString("fr-FR") + " € puis 7,5 % d'impôt, + 17,2 % de prélèvements sociaux"},
      {id: "av", nom: "Assurance vie de moins de 8 ans", impot: G * (R.IR_PFU + R.PS_AV), detail: "12,8 % d'impôt + 17,2 % de prélèvements sociaux = 30 %"},
      {id: "pel", nom: "PEL ou CEL ouvert depuis 2018", impot: G * R.PFU_LOGEMENT, detail: "12,8 % d'impôt + 17,2 % de prélèvements sociaux = 30 %"},
      {id: "cto", nom: "Compte-titres ou PEA de moins de 5 ans", impot: G * R.PFU, detail: "Flat tax : 12,8 % d'impôt + 18,6 % de prélèvements sociaux = 31,4 %"}
    ].map(x => Object.assign(x, {impot: round2(x.impot), net: round2(G - x.impot)}));
    return L;
  }
  /* Remboursement anticipé partiel : réduire la durée ou la mensualité */
  function rembPartiel(o) {
    const r = o.taux / 100 / 12, n = Math.round(o.annees * 12), M = r === 0 ? o.crd / n : o.crd * r / (1 - Math.pow(1 + r, -n));
    const crd2 = Math.max(0, o.crd - o.somme), avant = M * n;
    const n2 = crd2 <= 0 ? 0 : r === 0 ? crd2 / M : -Math.log(1 - r * crd2 / M) / Math.log(1 + r);
    const M2 = crd2 <= 0 ? 0 : r === 0 ? crd2 / n : crd2 * r / (1 - Math.pow(1 + r, -n));
    const iraR = ira(o.somme, o.taux, o.crd);
    return {mensualite: round2(M), crd2: round2(crd2), interetsAvant: round2(avant - o.crd),
      duree: {mois: Math.ceil(n2), gagnes: n - Math.ceil(n2), economie: round2(avant - o.somme - M * n2)},
      mens: {mensualite: round2(M2), baisse: round2(M - M2), economie: round2(avant - o.somme - M2 * n)}, ira: iraR};
  }
  /* Assurance emprunteur : banque vs délégation */
  function assurance(o) {
    const a = amortissement(o.capital, o.taux, o.annees, o.tauxA, o.crdA), b = amortissement(o.capital, o.taux, o.annees, o.tauxB, o.crdB);
    return {coutA: a.assurance, coutB: b.assurance, economie: round2(a.assurance - b.assurance), mensA: round2(a.assurance / (o.annees * 12)), mensB: round2(b.assurance / (o.annees * 12))};
  }

  /* Impôt sur le revenu complet (revenus 2025, imposition 2026) */
  Object.assign(IR, {salMin: 509, salMax: 14555, penMin: 454, penMax: 4439, isole: 4262, microFoncier: 0.30, microFoncierMax: 15000,
    donsCol: 2000, emploiBase: 12000, emploiParEnfant: 1500, emploiMax: 15000, gardeMax: 3500});
  function abatSal(x) { return x > 0 ? Math.min(x, Math.min(IR.salMax, Math.max(IR.salMin, x * 0.10))) : 0; }
  function impotComplet(o) {
    const couple = !!o.couple, enf = Math.max(0, o.enfants || 0), isole = !couple && !!o.parentIsole && enf > 0;
    const D = couple ? [o.d1, o.d2] : [o.d1];
    const lignes = [];
    let salNet = 0, salBrut = 0;
    D.forEach((d, k) => { const a = abatSal(d.salaires || 0); salBrut += d.salaires || 0; salNet += (d.salaires || 0) - a; if (d.salaires) lignes.push({k: "sal", who: k, brut: d.salaires, abat: a}); });
    const penBrut = D.reduce((t, d) => t + (d.pensions || 0), 0);
    let penAbat = D.reduce((t, d) => t + (d.pensions > 0 ? Math.min(d.pensions, Math.max(IR.penMin, d.pensions * 0.10)) : 0), 0); penAbat = Math.min(penAbat, IR.penMax);
    const loyers = Math.max(0, o.loyers || 0), foncier = loyers * (1 - IR.microFoncier);
    const global = Math.max(0, salNet + penBrut - penAbat + foncier);
    const per = Math.max(0, o.per || 0), rni = Math.max(0, Math.floor(global - per));
    // Parts
    let parts = couple ? 2 : 1; for (let i = 1; i <= enf; i++) parts += i <= 2 ? .5 : 1; if (isole) parts += .5;
    const base = couple ? 2 : 1;
    const brutParts = bareme(rni / parts, IR.tranches) * parts, brutBase = bareme(rni / base, IR.tranches) * base;
    let plafond; if (isole) { const demi = (parts - base) * 2; plafond = IR.isole + (demi - 2) * IR.plafondDemiPart; } else plafond = (parts - base) * 2 * IR.plafondDemiPart;
    const avantage = brutBase - brutParts, plafonne = avantage > plafond + 0.5, apresQF = plafonne ? brutBase - plafond : brutParts;
    const dPlaf = couple ? IR.decoteCouple : IR.decoteSeul;
    const decote = apresQF > 0 && apresQF < dPlaf / IR.decoteTaux ? Math.min(apresQF, dPlaf - IR.decoteTaux * apresQF) : 0;
    const apresDecote = Math.max(0, apresQF - decote);
    // Réductions (plafonnées à l'impôt) puis crédits (remboursables)
    const donsCol = Math.min(Math.max(0, o.donsCol || 0), IR.donsCol), donsColSurplus = Math.max(0, (o.donsCol || 0) - IR.donsCol);
    const donsAutres = Math.min(Math.max(0, o.dons || 0) + donsColSurplus, rni * 0.20);
    const redDons = donsCol * 0.75 + donsAutres * 0.66;
    const redApplied = Math.min(apresDecote, redDons);
    const emploiPlaf = Math.min(IR.emploiMax, IR.emploiBase + IR.emploiParEnfant * enf), emploi = Math.min(Math.max(0, o.emploi || 0), emploiPlaf) * 0.5;
    const nbG = Math.min(enf, Math.max(0, o.enfantsMoins6 || 0)), garde = Math.min(Math.max(0, o.garde || 0), IR.gardeMax * nbG) * 0.5;
    const credits = emploi + garde;
    let bareNet = apresDecote - redApplied; if (bareNet > 0 && bareNet < 61 && credits === 0) bareNet = 0;
    const pfu = Math.max(0, o.capitaux || 0) * 0.128;
    const net = bareNet + pfu - credits;
    const q = rni / parts; let tmi = 0; for (const [lim, t] of IR.tranches) { tmi = t; if (q <= lim) break; }
    const pasBase = salBrut + penBrut + loyers, tauxPAS = pasBase > 0 ? Math.max(0, apresDecote) / pasBase * 100 : 0;
    return {couple, isole, parts, lignes, salBrut, salNet: Math.round(salNet), penBrut, penAbat: Math.round(penAbat), loyers, foncier: Math.round(foncier), global: Math.round(global), per, rni,
      quotient: round2(q), detail: baremeDetail(q, IR.tranches), brutParts: Math.round(brutParts), brutBase: Math.round(brutBase), avantage: Math.round(avantage), plafond, plafonne,
      apresQF: Math.round(apresQF), decote: Math.round(decote), apresDecote: Math.round(apresDecote), redDons: Math.round(redDons), redApplied: Math.round(redApplied), donsCol, donsAutres: Math.round(donsAutres),
      emploi: Math.round(emploi), emploiPlaf, garde: Math.round(garde), credits: Math.round(credits), bareNet: Math.round(bareNet), pfu: Math.round(pfu), net: Math.round(net), tmi: tmi * 100,
      tauxMoyen: rni ? round2(Math.max(0, net) / rni * 100) : 0, tauxPAS: Math.round(tauxPAS * 10) / 10};
  }

  /* ===== Outils avancés (règles au 22 décembre 2026) ===== */

  /* PTZ (depuis le 1er avril 2025, prolongé jusqu'au 31/12/2027) */
  const PTZ = {
    ress: {A: [49000, 73500, 88200, 102900, 117600, 132300, 147000, 161700], B1: [34500, 51750, 62100, 72450, 82800, 93150, 103500, 113850],
      B2: [31500, 47250, 56700, 66150, 75600, 85050, 94500, 103950], C: [28500, 42750, 51300, 59850, 68400, 76950, 85500, 94050]},
    cout: {A: [150000, 225000, 270000, 315000, 360000], B1: [135000, 202500, 243000, 283500, 324000], B2: [110000, 165000, 198000, 231000, 264000], C: [100000, 150000, 180000, 210000, 240000]},
    tranches: {A: [25000, 31000, 37000, 49000], B1: [21500, 26000, 30000, 34500], B2: [18000, 22500, 27000, 31500], C: [15000, 19500, 24000, 28500]},
    coef: [1, 1.5, 1.8, 2.1, 2.4],
    quotites: {collectif: [.5, .4, .4, .2], maison: [.3, .2, .2, .1], ancien: [.5, .4, .4, .2]},
    durees: [[25, 10], [20, 8], [15, 2], [10, 0]]
  };
  function ptz(o) {
    const z = o.zone === "Abis" ? "A" : o.zone, np = Math.max(1, Math.round(o.personnes || 1));
    if (!o.primo) return {eligible: false, raison: "Il faut ne pas avoir été propriétaire de sa résidence principale depuis 2 ans."};
    if (o.type === "ancien" && !(z === "B2" || z === "C")) return {eligible: false, raison: "Dans l'ancien, le PTZ n'existe qu'en zones B2 et C (avec au moins 25 % de travaux)."};
    if (o.type === "ancien" && (o.travaux || 0) < 0.25 * o.cout) return {eligible: false, raison: "Dans l'ancien, les travaux doivent faire au moins 25 % du coût total de l'opération."};
    const plancher = o.cout / 9, revenu = Math.max(o.rfr || 0, plancher), plafond = PTZ.ress[z][Math.min(8, np) - 1];
    if (revenu > plafond) return {eligible: false, revenu, plancher, plafond, raison: "Revenu retenu de " + Math.round(revenu).toLocaleString("fr-FR") + " € au-dessus du plafond de " + plafond.toLocaleString("fr-FR") + " €."};
    const coef = PTZ.coef[Math.min(5, np) - 1], quot = revenu / coef;
    let t = PTZ.tranches[z].findIndex(lim => quot <= lim); if (t < 0) t = 3;
    const coutPlaf = PTZ.cout[z][Math.min(5, np) - 1], coutRetenu = Math.min(o.cout, coutPlaf), quotite = PTZ.quotites[o.type][t];
    return {eligible: true, revenu, plancher, plafond, coef, quotient: round2(quot), tranche: t + 1, coutPlaf, coutRetenu, quotite,
      montant: Math.floor(quotite * coutRetenu), duree: PTZ.durees[t][0], differe: PTZ.durees[t][1]};
  }

  /* Taux actuariel par dichotomie : flux[0] reçu, flux[t] payés (t en mois) */
  function tauxActuariel(recu, paiements) {
    let lo = 0, hi = 0.05;
    const va = i => paiements.reduce((s, p, t) => s + p / Math.pow(1 + i, t + 1), 0);
    if (va(0) <= recu) return 0;
    for (let k = 0; k < 100; k++) { const mid = (lo + hi) / 2; if (va(mid) > recu) lo = mid; else hi = mid; }
    return Math.pow(1 + (lo + hi) / 2, 12) - 1;
  }
  const USURE = {moins10: 4.09, de10a20: 4.68, plus20: 5.40, trimestre: "4e trimestre 2026"};

  /* Plan de financement complet : prêt principal + PTZ + prêt épargne logement, lissage, HCSF, TAEG */
  function planFinancement(o) {
    const neuf = o.type !== "ancien", prix = Math.max(0, o.prix || 0), travaux = Math.max(0, o.travaux || 0);
    const nt = notaire({prix, neuf, primo: o.primo});
    const g = Math.max(0, o.garantiePct || 0) / 100, frais = Math.max(0, o.fraisDossier || 0), apport = Math.max(0, o.apport || 0);
    const cout = prix + travaux, besoin = cout + nt.total + frais;
    const L = Math.max(0, (besoin - apport) / (1 - g)), garantie = L * g;
    const P = o.ptzOn ? ptz({zone: o.zone, personnes: o.personnes, rfr: o.rfr, cout, type: o.type, travaux, primo: o.primo}) : null;
    let ptzAmt = P && P.eligible ? Math.min(P.montant, Math.floor(L / 2)) : 0;   // le PTZ ne peut pas dépasser les autres prêts
    const pelAmt = Math.max(0, Math.min(o.pel && o.pel.montant || 0, L - ptzAmt));
    const princ = Math.max(0, L - ptzAmt - pelAmt);
    const n = Math.round((o.duree || 20) * 12), r = (o.taux || 0) / 1200, ta = (o.tauxAss || 0) / 1200;
    // échéanciers des prêts annexes
    const ptzN = P && ptzAmt ? P.duree * 12 : 0, ptzD = P && ptzAmt ? P.differe * 12 : 0;
    const ptzPay = t => (ptzAmt && t > ptzD && t <= ptzN) ? ptzAmt / (ptzN - ptzD) : 0;
    const pelN = pelAmt ? Math.round((o.pel.duree || 10) * 12) : 0, pr = pelAmt ? (o.pel.taux || 0) / 1200 : 0;
    const pelM = pelAmt ? (pr === 0 ? pelAmt / pelN : pelAmt * pr / (1 - Math.pow(1 + pr, -pelN))) : 0;
    const pelPay = t => t <= pelN ? pelM : 0;
    const N = Math.max(n, ptzN, pelN);
    // prêt principal : classique ou lissé
    const annuite = r === 0 ? princ / n : princ * r / (1 - Math.pow(1 + r, -n));
    let lisse = false, lissageImpossible = false, Mtot = 0, princPay = () => annuite;
    if (o.lissage && (ptzAmt || pelAmt) && princ > 0) {
      if (ptzN > n || pelN > n) lissageImpossible = true;
      else {
        const autres = t => ptzPay(t) + pelPay(t) + (t <= ptzN ? ta * ptzAmt : 0) + (t <= pelN ? ta * pelAmt : 0);
        let sv = 0, so = 0; for (let t = 1; t <= n; t++) { const v = Math.pow(1 + r, -t); sv += v; so += autres(t) * v; }
        Mtot = (princ + so) / sv;
        let ok = true; for (let t = 1; t <= n; t++) if (Mtot - autres(t) < 0) ok = false;
        if (ok) { lisse = true; princPay = t => Mtot - autres(t); } else lissageImpossible = true;
      }
    }
    const assM = ta * (princ + ptzAmt + pelAmt);
    let crdP = princ, crdT = ptzAmt, crdE = pelAmt, intP = 0, intE = 0, assT = 0, maxM = 0, minM = Infinity;
    const mois = [], ans = []; let cur = null;
    for (let t = 1; t <= N; t++) {
      let pp = 0, ip = 0; if (t <= n && crdP > 0.005) { ip = crdP * r; pp = Math.min(crdP + ip, princPay(t)); crdP = Math.max(0, crdP - (pp - ip)); }
      const tp = Math.min(crdT, ptzPay(t)); crdT = Math.max(0, crdT - tp);
      let ep = 0, ie = 0; if (t <= pelN && crdE > 0.005) { ie = crdE * pr; ep = Math.min(crdE + ie, pelM); crdE = Math.max(0, crdE - (ep - ie)); }
      const a = (t <= n ? ta * princ : 0) + (t <= ptzN ? ta * ptzAmt : 0) + (t <= pelN ? ta * pelAmt : 0);
      const tot = pp + tp + ep + a; intP += ip; intE += ie; assT += a; maxM = Math.max(maxM, tot); if (tot > 0.5) minM = Math.min(minM, tot);
      mois.push({t, principal: pp, ptz: tp, pel: ep, ass: a, total: tot});
      if (!cur) cur = {annee: Math.ceil(t / 12), paye: 0, interets: 0, assurance: 0, capital: 0};
      cur.paye += tot; cur.interets += ip + ie; cur.assurance += a; cur.capital += (pp - ip) + tp + (ep - ie);
      if (t % 12 === 0 || t === N) { cur.crd = crdP + crdT + crdE; cur.mensualite = cur.paye / (t % 12 === 0 ? 12 : t % 12); ans.push(Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, k === "annee" ? v : round2(v)]))); cur = null; }
    }
    // paliers (périodes à mensualité constante)
    const paliers = []; mois.forEach(m => { const v = Math.round(m.total); const last = paliers[paliers.length - 1]; if (last && Math.abs(last.montant - v) <= 1) last.fin = m.t; else paliers.push({debut: m.t, fin: m.t, montant: v}); });
    const recu = L - frais - garantie, taeg = tauxActuariel(recu, mois.map(m => m.total)) * 100;
    const dureeMax = Math.max(n, ptzN, pelN) / 12, usure = n >= 240 ? USURE.plus20 : n >= 120 ? USURE.de10a20 : USURE.moins10;
    const revenus = Math.max(0, o.revenus || 0), charges = Math.max(0, o.charges || 0);
    const endet = revenus ? (maxM + charges) / revenus * 100 : 0;
    const dureeMaxHCSF = (neuf || travaux > 0) ? 27 : 25;
    return {neuf, prix, travaux, cout, notaire: nt, frais, garantie: round2(garantie), besoin: round2(besoin), apport, L: round2(L), ptz: P, ptzAmt, pelAmt: round2(pelAmt), pelM: round2(pelM), princ: round2(princ),
      annuite: round2(annuite), lisse, lissageImpossible, Mtot: round2(Mtot), assM: round2(assM), interets: round2(intP + intE), assurance: round2(assT), coutCredit: round2(intP + intE + assT + garantie + frais),
      maxM: round2(maxM), minM: round2(minM === Infinity ? 0 : minM), paliers, annees: ans, taeg: round2(taeg), usure, usureTrim: USURE.trimestre, depasseUsure: taeg > usure,
      endettement: round2(endet), resteAVivre: round2(revenus - charges - maxM), hcsfOk: endet <= 35.0001 && n / 12 <= 25 && dureeMax <= dureeMaxHCSF, dureeMax, dureeMaxHCSF, n, ptzN, ptzD, pelN};
  }

  /* IFI 2026 */
  const IFI = {seuil: 1300000, tranches: [[800000, 0], [1300000, .005], [2570000, .007], [5000000, .01], [10000000, .0125], [Infinity, .015]], abattRP: .3, plafDons: 50000};
  function ifi(o) {
    const rp = Math.max(0, o.rp || 0), autres = Math.max(0, o.autres || 0), dettes = Math.max(0, o.dettes || 0);
    const abatRP = rp * IFI.abattRP, brut = rp - abatRP + autres, net = Math.max(0, brut - dettes);
    if (net < IFI.seuil) return {rp, abatRP: round2(abatRP), autres, brut: round2(brut), dettes, net: round2(net), assujetti: false, du: 0, detail: baremeDetail(net, IFI.tranches)};
    const brutIfi = bareme(net, IFI.tranches), decote = net < 1400000 ? Math.max(0, 17500 - 0.0125 * net) : 0;
    const apresDecote = Math.max(0, brutIfi - decote), dons = Math.min(IFI.plafDons, 0.75 * Math.max(0, o.dons || 0), apresDecote);
    let du = apresDecote - dons, plaf = 0;
    if ((o.revenus || 0) > 0) { const exces = du + Math.max(0, o.impotsRevenus || 0) - 0.75 * o.revenus; if (exces > 0) { plaf = Math.min(du, exces); du -= plaf; } }
    return {rp, abatRP: round2(abatRP), autres, brut: round2(brut), dettes, net: round2(net), assujetti: true, brutIfi: round2(brutIfi), decote: round2(decote), apresDecote: round2(apresDecote), dons: round2(dons), plafonnement: round2(plaf), du: Math.round(du), detail: baremeDetail(net, IFI.tranches)};
  }

  /* Comparatif de placements dans la durée, net de fiscalité à la sortie */
  function croissance(initial, mensuel, taux, mois) {
    const r = Math.pow(1 + taux / 100, 1 / 12) - 1; let c = initial;
    for (let m = 1; m <= mois; m++) c = c * (1 + r) + mensuel;
    return c;
  }
  function comparPlacements(o) {
    const A = Math.max(1, Math.round(o.annees || 1)), M = A * 12, I = Math.max(0, o.initial || 0), V = Math.max(0, o.mensuel || 0), verse = I + V * M;
    const ab = o.couple ? R.AV_ABATT_COUPLE : R.AV_ABATT_SEUL, tmi = (o.tmi || 0) / 100, tmiR = (o.tmiRetraite === undefined ? o.tmi : o.tmiRetraite) / 100;
    const out = [];
    const add = (id, nom, capital, impot, detail, extra) => out.push(Object.assign({id, nom, verse, capital: round2(capital), impot: round2(impot), net: round2(capital - impot), gainNet: round2(capital - impot - verse), detail}, extra || {}));
    // Livret A : intérêts nets d'impôt
    const cl = croissance(I, V, o.tLivret, M); add("livret", "Livret A / LDDS", cl, 0, "Aucun impôt. Plafond de 22 950 € (Livret A) + 12 000 € (LDDS) : au-delà, l'argent ne peut pas y aller.", {plafond: verse > 34950});
    // Assurance vie fonds euros : PS de 17,2 % prélevés chaque année sur les intérêts
    const cfe = croissance(I, V, o.tFE * (1 - R.PS_AV), M), gfe = Math.max(0, cfe - verse);
    const irFe = A >= 8 ? Math.max(0, gfe - ab) * (verse <= R.AV_SEUIL_VERS ? R.AV_TAUX_8ANS : R.IR_PFU) : gfe * R.IR_PFU;
    add("avfe", "Assurance vie · fonds euros", cfe, irFe, "17,2 % de prélèvements sociaux pris chaque année sur les intérêts. À la sortie : " + (A >= 8 ? "abattement de " + ab.toLocaleString("fr-FR") + " € puis 7,5 %." : "12,8 % (contrat de moins de 8 ans)."));
    // Assurance vie UC
    const cuc = croissance(I, V, o.tUC, M), guc = Math.max(0, cuc - verse);
    const irUc = A >= 8 ? Math.max(0, guc - ab) * (verse <= R.AV_SEUIL_VERS ? R.AV_TAUX_8ANS : R.IR_PFU) : guc * R.IR_PFU;
    add("avuc", "Assurance vie · unités de compte", cuc, irUc + guc * R.PS_AV, "Prélèvements sociaux de 17,2 % à la sortie" + (A >= 8 ? ", abattement de " + ab.toLocaleString("fr-FR") + " € puis 7,5 % d'impôt." : " + 12,8 % d'impôt."));
    // PEA
    const cpea = croissance(I, V, o.tActions, M), gpea = Math.max(0, cpea - verse);
    add("pea", "PEA (actions)", cpea, gpea * (A >= 5 ? R.PS_STD : R.PFU), A >= 5 ? "Après 5 ans : pas d'impôt, 18,6 % de prélèvements sociaux sur les gains." : "Retrait avant 5 ans : 31,4 % sur les gains et clôture du plan.", {plafond: verse > 150000});
    // CTO
    const ccto = croissance(I, V, o.tActions, M), gcto = Math.max(0, ccto - verse);
    add("cto", "Compte-titres (mêmes actions)", ccto, gcto * R.PFU, "Flat tax de 31,4 % sur la plus-value (les dividendes, taxés chaque année, ne sont pas comptés à part ici).");
    // PER : versements déduits, sortie en capital
    const cper = croissance(I, V, o.tPER, M), gper = Math.max(0, cper - verse), econ = verse * tmi;
    add("per", "PER (sortie en capital)", cper, verse * tmiR + gper * R.PFU, "Versements déduits à " + Math.round(tmi * 100) + " % : " + Math.round(econ).toLocaleString("fr-FR") + " € d'impôt économisé en route. À la sortie : versements au barème (TMI " + Math.round(tmiR * 100) + " %), gains à 31,4 %. Bloqué jusqu'à la retraite.", {economie: round2(econ), effort: round2(verse - econ)});
    return {annees: A, verse, liste: out};
  }

  /* PER : sortie en capital ou en rente */
  function fractionRVTO(age) { return age < 50 ? .7 : age < 60 ? .5 : age < 70 ? .4 : .3; }
  function perSortie(o) {
    const K = Math.max(0, o.capital || 0), Vv = Math.min(K, Math.max(0, o.versements || 0)), G = K - Vv, age = o.age || 64;
    const R0 = Math.max(0, o.revenu || 0), fam = {couple: !!o.couple, enfants: 0}, imp = x => impotRevenu(Object.assign({revenu: x}, fam)).net;
    const base = imp(R0), surplus = x => Math.max(0, imp(R0 + x) - base);
    const tmi = impotRevenu(Object.assign({revenu: R0}, fam)).tmi;
    const N = Math.max(1, Math.round(o.fraction || 5));
    const irV = o.deduits ? surplus(Vv) : 0, irVfrac = o.deduits ? surplus(Vv / N) * N : 0, taxeG = G * R.PFU;
    const netCap = K - irV - taxeG, netFrac = K - irVfrac - taxeG;
    const renteB = K * (o.conversion || 0) / 100, frac = fractionRVTO(age);
    let irR, psR;
    if (o.deduits) { irR = surplus(renteB * 0.9); psR = renteB * frac * R.PS_STD; }
    else { irR = surplus(renteB * frac); psR = renteB * frac * R.PS_STD; }
    const netR = renteB - irR - psR, equilibre = netR > 0 ? netFrac / netR : Infinity;
    const esp = Math.max(age, o.esperance || 88), totalRente = netR * (esp - age);
    return {K, versements: Vv, gains: round2(G), tmi, irV: round2(irV), irVfrac: round2(irVfrac), N, taxeG: round2(taxeG), netCap: round2(netCap), netFrac: round2(netFrac), renteB: round2(renteB), renteBM: round2(renteB / 12), irR: round2(irR), psR: round2(psR), netR: round2(netR), netRM: round2(netR / 12),
      frac, equilibre: round2(equilibre), ageEquilibre: round2(age + equilibre), esperance: esp, totalRente: round2(totalRente)};
  }

  /* Stratégie de transmission : ne rien faire vs donner maintenant (+ assurance vie) */
  function strategieTransmission(o) {
    const n = Math.max(1, Math.round(o.enfants || 1)), age = o.age || 60, ageD = Math.max(age, o.ageDeces || 85), ans = ageD - age;
    const gr = Math.pow(1 + (o.croissance || 0) / 100, ans), Pat = Math.max(0, o.patrimoine || 0);
    // A : tout en succession
    const partA = Pat * gr / n, dA = droits(partA, "enfant"), totalA = dA.droits * n;
    // B : donation (pleine ou nue-propriété) + don familial + assurance vie avant 70 ans
    const D = Math.min(Pat / n, Math.max(0, o.donation || 0)), np = o.mode === "np", u = usufruit(age), valTax = np ? D * (1 - u) : D;
    const fam = o.donFamilial && age < 80 ? Math.min(31865, Math.max(0, Pat / n - D)) : 0;
    const avTot = Math.min(Math.max(0, Pat - n * (D + fam)), Math.max(0, o.av || 0)), avParEnf = avTot / n;
    const dDon = droits(valTax, "enfant"), droitsDon = dDon.droits;
    const rappel = ans < 15, deja = rappel ? Math.min(100000, valTax) : 0;
    const resteNow = Pat - n * (D + fam) - avTot;
    const resteDec = resteNow * gr + (np ? 0 : 0);
    const dB = droits(resteDec / n, "enfant", {dejaUtilise: deja});
    const avCap = avParEnf * gr, taxeAV = avDeces({capitalAvant70: avCap}).taxe990I;
    const totalB = (droitsDon + dB.droits + taxeAV) * n;
    const recuB = (D * gr + fam * gr + avCap + resteDec / n) - (droitsDon + dB.droits + taxeAV);
    return {n, age, ageD, ans, gr: round2(gr), partA: round2(partA), droitsA: round2(dA.droits), totalA: round2(totalA), recuA: round2(partA - dA.droits),
      D, np, u, valTax: round2(valTax), fam, avTot, avParEnf: round2(avParEnf), avCap: round2(avCap), taxeAV: round2(taxeAV), droitsDon: round2(droitsDon), abattDon: dDon.abattement,
      rappel, deja: round2(deja), resteNow: round2(resteNow), resteDec: round2(resteDec), droitsSuccB: round2(dB.droits), abattSuccB: dB.abattement, totalB: round2(totalB), recuB: round2(recuB), economie: round2(totalA - totalB)};
  }

  const C = {PTZ, ptz, planFinancement, tauxActuariel, USURE, IFI, ifi, comparPlacements, croissance, perSortie, fractionRVTO, strategieTransmission, R, EMOL, impotComplet, abatSal, IR, notaire, amortissement, budgetAchat, epargne, objectifEpargne, partsFiscales, impotRevenu, enveloppes, rembPartiel, assurance, LIENS, usufruit, QD, succession, droits, bareme, baremeDetail, BAREMES, avDeces, avRachat, placement, PRODUITS, quinzaines, interetsQuinzaines, capacite, mensualite, per, bonusMalus, ira};
  if (typeof module !== "undefined" && module.exports) module.exports = C; else root.Calc = C;
})(typeof window !== "undefined" ? window : this);
