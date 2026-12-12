/* Atelier calculs du crédit immobilier.
   Chaque appel fabrique un exercice neuf (chiffres tirés au hasard) avec la formule et le corrigé pas à pas.
   Règles nationales au 13 décembre 2026. Utilisé par index.html (window.ImmoCalc) et testable avec Node. */
(function (root) {
  "use strict";

  /* ---------- outils ---------- */
  const rnd = (a, b, step) => { step = step || 1; return a + step * Math.floor(Math.random() * (Math.round((b - a) / step) + 1)); };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const fmt = (v, d) => new Intl.NumberFormat("fr-FR", {minimumFractionDigits: d, maximumFractionDigits: d}).format(v).replace(/ /g, " ");
  const neg = x => x.replace(/^-/, "−");
  const E = v => neg(fmt(Math.round(v), 0)) + " €";
  const E2 = v => neg(fmt(v, 2)) + " €";
  const P = (v, d) => fmt(v, d === undefined ? 2 : d) + " %";
  const N = (v, d) => fmt(v, d || 0);
  const r2 = v => Math.round(v * 100) / 100;
  const r0 = v => Math.round(v);
  const TAUX = [3.20, 3.35, 3.50, 3.60, 3.65, 3.75, 3.80, 3.90, 4.00, 4.10];
  const ANS = [15, 20, 25];
  const tm = taux => taux / 1200;
  const fac = (taux, n) => { const t = tm(taux); return t / (1 - Math.pow(1 + t, -n)); };
  const mens = (C, taux, n) => C * fac(taux, n);
  const capital = (M, taux, n) => M / fac(taux, n);
  const crdApres = (C, taux, n, k) => { const M = mens(C, taux, n), t = tm(taux); return M * (1 - Math.pow(1 + t, -(n - k))) / t; };
  const T = v => fmt(v, 7).replace(/0+$/, "").replace(/,$/, "");
  const tolE = (a, rel, min) => Math.max(min, Math.abs(a) * rel);
  let seq = 0;
  function Q(fam, lvl, o) {
    seq++;
    return Object.assign({id: "gen-" + fam + "-" + Date.now().toString(36) + "-" + seq, gen: true, u: "immo13", l: lvl, t: "calc", fam}, o);
  }
  function mensSteps(C, taux, n) {
    const t = tm(taux), p = Math.pow(1 + t, -n), M = C * t / (1 - p);
    return {M, steps: [
      "Taux mensuel : t = " + P(taux) + " ÷ 12 = " + T(t) + " (en décimal).",
      "Nombre de mensualités : n = " + n + ".",
      "(1 + t)^−n = " + T(1 + t) + "^−" + n + " = " + fmt(p, 6) + ".",
      "M = C × t ÷ (1 − (1 + t)^−n) = " + E(C) + " × " + T(t) + " ÷ " + fmt(1 - p, 6) + " = " + E2(M) + "."]};
  }

  /* ---------- barèmes ---------- */
  const PTZ = {
    zones: ["A bis et A", "B1", "B2", "C"],
    seuils: [[25000, 31000, 37000, 49000], [21500, 26000, 30000, 34500], [18000, 22500, 27000, 31500], [15000, 19500, 24000, 28500]],
    plafonds: [[150000, 225000, 270000, 315000, 360000], [135000, 202500, 243000, 283500, 324000], [110000, 165000, 198000, 231000, 264000], [100000, 150000, 180000, 210000, 240000]],
    coef: [1, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0, 3.3],
    quot: {appart: [50, 40, 40, 20], maison: [30, 20, 20, 10], ancien: [50, 40, 40, 20]},
    duree: [[25, 10], [20, 8], [15, 2], [10, 0]]
  };
  function ptzCalc(z, pers, type, rfr, cout) {
    const retenu = Math.max(rfr, cout / 9), co = PTZ.coef[Math.min(pers, 8) - 1], quo = retenu / co;
    const tr = PTZ.seuils[z].findIndex(s => quo <= s);
    if (tr < 0) return {retenu, co, quo, tr: -1};
    const plaf = PTZ.plafonds[z][Math.min(pers, 5) - 1], base = Math.min(cout, plaf), q = PTZ.quot[type][tr], mont = base * q / 100;
    const [dur, dif] = PTZ.duree[tr];
    return {retenu, co, quo, tr, plaf, base, q, mont, dur, dif, mensu: mont / ((dur - dif) * 12)};
  }
  const DMTO = {normal: 6.3185, primo: 5.8067};

  /* ---------- familles ---------- */
  const F = [];
  function fam(id, titre, sub, formule, gens) { F.push({id, titre, sub, formule, gens}); }

  fam("taux", "Taux, points de base et usure", "Taux mensuel, actuariel, seuil de l'usure",
    "t = taux annuel ÷ 12 · usure = taux moyen × 4 ÷ 3 · actuariel = (1 + t)^12 − 1",
    [lvl => {
      const x = pick(TAUX), a = Math.round(x / 12 * 10000) / 10000;
      return Q("taux", lvl, {q: "Taux nominal annuel de " + P(x) + ". Quel est le taux mensuel proportionnel, en % ? (4 décimales)", a, suf: "%", tol: 0.0001,
        steps: ["Méthode proportionnelle : taux annuel ÷ 12.", P(x) + " ÷ 12 = " + P(x / 12, 4) + "."], x: "En décimal, pour les formules : t = " + T(x / 1200) + ".", hint: "taux mensuel = taux annuel ÷ 12"});
    }, lvl => {
      const tem = rnd(300, 430) / 100, a = r2(tem * 4 / 3);
      return Q("taux", lvl, {q: "Le taux effectif moyen d'une catégorie de prêts était de " + P(tem) + " le trimestre précédent. Quel est le seuil de l'usure ? (2 décimales)", a, suf: "%", tol: 0.01,
        steps: ["Usure = taux moyen majoré d'un tiers = taux moyen × 4 ÷ 3.", P(tem) + " × 4 ÷ 3 = " + P(tem * 4 / 3, 4) + ", arrondi à " + P(a) + "."], x: "Le TAEG de l'offre ne doit pas dépasser ce seuil.", hint: "usure = taux moyen × 4 ÷ 3"});
    }, lvl => {
      const x = pick(TAUX), pb = pick([10, 15, 20, 25, 30, 40, 50]), up = Math.random() < 0.6, a = r2(x + (up ? pb : -pb) / 100);
      return Q("taux", lvl, {q: "Taux de " + P(x) + ", " + (up ? "hausse" : "baisse") + " de " + pb + " points de base. Nouveau taux ?", a, suf: "%", tol: 0.001,
        steps: ["1 point de base = 0,01 %. " + pb + " points de base = " + P(pb / 100) + ".", P(x) + (up ? " + " : " − ") + P(pb / 100) + " = " + P(a) + "."], x: "", hint: "1 point de base = 0,01 %"});
    }, lvl => {
      const x = pick(TAUX), t = x / 1200, a = r2((Math.pow(1 + t, 12) - 1) * 100);
      return Q("taux", Math.max(lvl, 3), {q: "Taux nominal de " + P(x) + " (mensuel proportionnel). Quel est le taux actuariel annuel équivalent ? (2 décimales)", a, suf: "%", tol: 0.01,
        steps: ["t = " + P(x) + " ÷ 12 = " + T(t) + ".", "Taux actuariel = (1 + t)^12 − 1 = " + T(1 + t) + "^12 − 1 = " + fmt(Math.pow(1 + t, 12) - 1, 6) + ".", "Soit " + P(a) + "."], x: "C'est une des raisons pour lesquelles le TAEG dépasse toujours un peu le taux nominal.", hint: "actuariel = (1 + t)^12 − 1"});
    }, lvl => {
      const seuil = pick([4.09, 4.68, 5.40, 5.52]), a = r2(seuil * 3 / 4);
      return Q("taux", Math.max(lvl, 3), {q: "Le seuil de l'usure d'une catégorie est de " + P(seuil) + ". Quel était le taux effectif moyen qui a servi à le calculer ? (2 décimales)", a, suf: "%", tol: 0.01,
        steps: ["Usure = taux moyen × 4 ÷ 3, donc taux moyen = usure × 3 ÷ 4.", P(seuil) + " × 3 ÷ 4 = " + P(seuil * 3 / 4, 4) + "."], x: "", hint: "taux moyen = usure × 3 ÷ 4"});
    }]);

  fam("mens", "La mensualité", "Avec le tableau pour 100 000 € ou avec la formule",
    "M = C × t ÷ (1 − (1 + t)^−n)",
    [lvl => {
      const x = pick(TAUX), y = pick(ANS), base = r2(mens(100000, x, y * 12)), C = rnd(120, 380, 5) * 1000, a = r2(C / 100000 * base);
      return Q("mens", lvl, {q: "Repère : 100 000 € sur " + y + " ans à " + P(x) + " = " + E2(base) + " par mois. Quelle mensualité pour " + E(C) + " ? (au centime)", a, suf: "€", tol: 0.05,
        steps: ["La mensualité est proportionnelle au capital.", E(C) + " ÷ 100 000 = " + N(C / 100000, 2) + ".", N(C / 100000, 2) + " × " + E2(base) + " = " + E2(a) + "."], x: "Ce repère permet de vérifier un ordre de grandeur en rendez-vous.", hint: "M = (C ÷ 100 000) × mensualité pour 100 000 €"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), C = rnd(120, 380, 5) * 1000, s = mensSteps(C, x, y * 12);
      return Q("mens", Math.max(lvl, 2), {q: "Prêt de " + E(C) + " sur " + y + " ans à " + P(x) + ". Mensualité hors assurance ? (au centime)", a: r2(s.M), suf: "€", tol: 0.5,
        steps: s.steps, x: "À la calculatrice : 1 + t, puissance −n, on fait 1 moins ce résultat, puis C × t divisé par ce nombre.", hint: "M = C × t ÷ (1 − (1 + t)^−n), t = taux ÷ 1 200, n = mois"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(160, 360, 5) * 1000, s = mensSteps(C, x, n), ta = pick([0.10, 0.12, 0.15, 0.20, 0.25, 0.30, 0.34]), qa = pick([50, 60, 70, 100]), qb = 100 - qa || 100;
      const qb2 = qa === 100 ? 100 : qb, ass = C * (qa + qb2) / 100 * ta / 100 / 12, a = r2(s.M + ass);
      return Q("mens", 3, {q: "Couple, prêt de " + E(C) + " sur " + y + " ans à " + P(x) + ". Assurance " + P(ta) + " par an sur le capital initial, quotités " + qa + " % / " + qb2 + " %. Mensualité totale, assurance comprise ? (au centime)", a, suf: "€", tol: 0.6,
        steps: s.steps.concat(["Quotité totale : " + qa + " + " + qb2 + " = " + (qa + qb2) + " %. Capital assuré : " + E(C * (qa + qb2) / 100) + ".", "Assurance : " + E(C * (qa + qb2) / 100) + " × " + P(ta) + " ÷ 12 = " + E2(ass) + " par mois.", "Total : " + E2(s.M) + " + " + E2(ass) + " = " + E2(a) + "."]), x: "C'est ce montant (assurance comprise) qui entre dans le taux d'effort HCSF.", hint: "M = C × t ÷ (1 − (1+t)^−n) · assurance = C × quotités × taux ÷ 12"});
    }]);

  fam("capa", "La capacité d'emprunt", "Mensualité maximum, capital empruntable, avec assurance",
    "Mensualité max = revenus × 35 % − crédits · C = M × (1 − (1 + t)^−n) ÷ t · avec assurance : C = M ÷ (f + a ÷ 12)",
    [lvl => {
      const rev = rnd(2200, 6500, 50), ch = pick([0, 0, 120, 180, 230, 290, 350]), a = r2(rev * 0.35 - ch);
      return Q("capa", lvl, {q: "Revenus nets avant impôt de " + E(rev) + " par mois, crédits en cours de " + E(ch) + ". Quelle mensualité maximum (assurance comprise) pour le nouveau prêt, au seuil de 35 % ?", a, suf: "€", tol: 0.5,
        steps: ["Plafond de charges : " + E(rev) + " × 35 % = " + E2(rev * 0.35) + ".", "Moins les crédits en cours : " + E2(rev * 0.35) + " − " + E(ch) + " = " + E2(a) + "."], x: "Assurance comprise : pour le prêt seul, il faut encore retirer l'assurance.", hint: "revenus × 35 % − crédits en cours"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, M = rnd(700, 1900, 10), C = capital(M, x, n), t = tm(x), p = Math.pow(1 + t, -n), a = r0(C);
      return Q("capa", Math.max(lvl, 2), {q: "Mensualité possible de " + E(M) + " hors assurance, sur " + y + " ans à " + P(x) + ". Quel capital peut-on emprunter ? (à l'euro)", a, suf: "€", tol: tolE(a, 0.002, 30),
        steps: ["t = " + T(t) + ", n = " + n + ".", "(1 + t)^−n = " + fmt(p, 6) + ", donc 1 − (1 + t)^−n = " + fmt(1 - p, 6) + ".", "C = M × (1 − (1 + t)^−n) ÷ t = " + E(M) + " × " + fmt(1 - p, 6) + " ÷ " + T(t) + " = " + E(C) + "."], x: "Vérification : la mensualité de " + E(C) + " sur " + y + " ans à " + P(x) + " redonne " + E2(mens(C, x, n)) + ".", hint: "C = M × (1 − (1 + t)^−n) ÷ t"});
    }, lvl => {
      const x = pick(TAUX), y = pick([20, 25]), n = y * 12, rev = rnd(3000, 7000, 50), ch = pick([0, 0, 150, 210, 280]), ta = pick([0.12, 0.18, 0.25, 0.30, 0.36]);
      const Mx = rev * 0.35 - ch, f = fac(x, n), aa = ta / 1200, C = Mx / (f + aa), a = r0(C);
      return Q("capa", 3, {q: "Revenus " + E(rev) + ", crédits en cours " + E(ch) + ". Prêt sur " + y + " ans à " + P(x) + ", assurance " + P(ta) + " par an sur le capital initial (un seul emprunteur, 100 %). Capacité d'emprunt au seuil de 35 % ? (à l'euro)", a, suf: "€", tol: tolE(a, 0.003, 50),
        steps: ["Mensualité maximum : " + E(rev) + " × 35 % − " + E(ch) + " = " + E2(Mx) + ", assurance comprise.", "f = t ÷ (1 − (1 + t)^−n) = " + fmt(f, 7) + " (mensualité pour 1 € emprunté).", "Assurance pour 1 € : " + P(ta) + " ÷ 12 = " + fmt(aa, 7) + ".", "C = " + E2(Mx) + " ÷ (" + fmt(f, 7) + " + " + fmt(aa, 7) + ") = " + E(C) + ".", "Vérification : " + E2(C * f) + " de prêt + " + E2(C * aa) + " d'assurance = " + E2(Mx) + "."], x: "Retirer l'assurance avant de calculer le capital est l'erreur la plus fréquente.", hint: "C = (revenus × 35 % − crédits) ÷ (f + taux assurance ÷ 1 200), f = t ÷ (1 − (1+t)^−n)"});
    }]);

  fam("effort", "Taux d'effort et reste à vivre", "HCSF, loyers à 70 %, revenu minimum",
    "Taux d'effort = charges de crédit ÷ revenus · loyers retenus à 70 % · reste à vivre = revenus − charges",
    [lvl => {
      const rev = rnd(2400, 6800, 50), m = rnd(600, 1900, 5), ch = pick([0, 140, 220, 310]), a = Math.round((m + ch) / rev * 1000) / 10;
      return Q("effort", lvl, {q: "Revenus " + E(rev) + ", nouvelle mensualité " + E(m) + " assurance comprise, autres crédits " + E(ch) + ". Taux d'effort ? (1 décimale)", a, suf: "%", tol: 0.1,
        steps: ["Charges : " + E(m) + " + " + E(ch) + " = " + E(m + ch) + ".", "Taux d'effort : " + E(m + ch) + " ÷ " + E(rev) + " = " + P((m + ch) / rev * 100, 2) + "."], x: a <= 35 ? "Sous 35 % : conforme au HCSF." : "Au-dessus de 35 % : il faut une dérogation ou un autre montage.", hint: "charges ÷ revenus × 100"});
    }, lvl => {
      const rev = rnd(2200, 5000, 50), loy = rnd(400, 1100, 10), m = rnd(700, 1800, 5), revR = rev + loy * 0.7, a = Math.round(m / revR * 1000) / 10;
      return Q("effort", Math.max(lvl, 2), {q: "Salaire " + E(rev) + ", loyers perçus " + E(loy) + " (retenus à 70 %). Mensualités totales de crédit " + E(m) + ". Taux d'effort ? (1 décimale)", a, suf: "%", tol: 0.1,
        steps: ["Loyers retenus : " + E(loy) + " × 70 % = " + E2(loy * 0.7) + ".", "Revenus retenus : " + E(rev) + " + " + E2(loy * 0.7) + " = " + E2(revR) + ".", "Taux d'effort : " + E(m) + " ÷ " + E2(revR) + " = " + P(m / revR * 100, 2) + "."], x: "", hint: "revenus = salaires + 70 % des loyers"});
    }, lvl => {
      const rev = rnd(2400, 6000, 50), m = rnd(700, 1800, 5), ch = pick([0, 150, 250]), a = r2(rev - m - ch);
      return Q("effort", lvl, {q: "Revenus " + E(rev) + ", mensualité " + E(m) + " assurance comprise, crédit auto " + E(ch) + ". Reste à vivre ?", a, suf: "€", tol: 0.5,
        steps: ["Reste à vivre = revenus − toutes les charges de crédit.", E(rev) + " − " + E(m) + " − " + E(ch) + " = " + E(a) + "."], x: "Aucune loi ne fixe de minimum : chaque banque a sa grille.", hint: "revenus − charges de crédit"});
    }, lvl => {
      const m = rnd(900, 2100, 5), ch = pick([0, 120, 200, 260]), a = r0((m + ch) / 0.35);
      return Q("effort", 3, {q: "Mensualité visée " + E(m) + " assurance comprise, autres crédits " + E(ch) + ". Quel revenu minimum faut-il pour rester à 35 % ? (à l'euro)", a, suf: "€", tol: 1.5,
        steps: ["Charges totales : " + E(m + ch) + ".", "Revenu minimum = charges ÷ 0,35 = " + E(m + ch) + " ÷ 0,35 = " + E2((m + ch) / 0.35) + "."], x: "", hint: "revenu minimum = charges ÷ 35 %"});
    }, lvl => {
      const rev = rnd(2600, 4500, 50), loy = rnd(450, 900, 10), mloc = rnd(450, 950, 5), mrp = pick([0, 0, 650, 800]), pond = loy * 0.7, net = mloc - pond, a = Math.round((mrp + Math.max(net, 0)) / (rev + Math.max(-net, 0)) * 1000) / 10;
      return Q("effort", 3, {q: "Méthode du différentiel : revenus " + E(rev) + ", " + (mrp ? "prêt résidence principale " + E(mrp) + ", " : "") + "loyer du bien locatif " + E(loy) + " pondéré à 70 %, mensualité du prêt locatif " + E(mloc) + ". Taux d'effort ? (1 décimale)", a, suf: "%", tol: 0.1,
        steps: ["Loyer pondéré : " + E(loy) + " × 70 % = " + E2(pond) + ".", "Différentiel : " + E(mloc) + " − " + E2(pond) + " = " + E2(net) + (net >= 0 ? " de charge nette." : " : un surplus qui s'ajoute aux revenus."), "Charges : " + E(mrp) + " + " + E2(Math.max(net, 0)) + " ; revenus : " + E2(rev + Math.max(-net, 0)) + ".", "Taux d'effort : " + P(a, 1) + "."], x: "Selon les banques, on applique les loyers à 70 % ou le différentiel : le résultat peut changer beaucoup.", hint: "charge nette = mensualité locative − 70 % du loyer"});
    }]);

  fam("cout", "Le coût du crédit", "Intérêts totaux, coût avec assurance et frais",
    "Intérêts = M × n − C · coût total = intérêts + assurance + frais",
    [lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(100, 350, 5) * 1000, M = r2(mens(C, x, n)), a = r2(M * n - C);
      return Q("cout", lvl, {q: "Prêt de " + E(C) + ", " + n + " mensualités de " + E2(M) + " hors assurance. Coût des intérêts ? (à l'euro)", a, suf: "€", tol: 1,
        steps: ["Total remboursé : " + E2(M) + " × " + n + " = " + E2(M * n) + ".", "Intérêts : " + E2(M * n) + " − " + E(C) + " = " + E2(a) + "."], x: "", hint: "intérêts = M × n − C"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(100, 350, 5) * 1000, s = mensSteps(C, x, n), a = r0(r2(s.M) * n - C);
      return Q("cout", Math.max(lvl, 2), {q: "Prêt de " + E(C) + " sur " + y + " ans à " + P(x) + ". Coût total des intérêts ? (à l'euro)", a, suf: "€", tol: Math.max(3, n * 0.01),
        steps: s.steps.concat(["Intérêts : " + E2(r2(s.M)) + " × " + n + " − " + E(C) + " = " + E(a) + "."]), x: "Sur " + y + " ans, les intérêts représentent " + P(a / C * 100, 0) + " du capital emprunté.", hint: "M = C × t ÷ (1 − (1+t)^−n), puis intérêts = M × n − C"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(150, 320, 5) * 1000, M = r2(mens(C, x, n)), ta = pick([0.15, 0.20, 0.25, 0.30]), dos = pick([0, 500, 800, 1000, 1200]), gar = rnd(1500, 3500, 100);
      const ass = C * ta / 100 * y, int = M * n - C, a = r0(int + ass + dos + gar);
      return Q("cout", 3, {q: "Prêt de " + E(C) + " sur " + y + " ans, mensualité " + E2(M) + " hors assurance. Assurance " + P(ta) + " par an sur le capital initial, frais de dossier " + E(dos) + ", caution " + E(gar) + ". Coût total du crédit ? (à l'euro)", a, suf: "€", tol: 2,
        steps: ["Intérêts : " + E2(M) + " × " + n + " − " + E(C) + " = " + E2(int) + ".", "Assurance : " + E(C) + " × " + P(ta) + " × " + y + " ans = " + E2(ass) + ".", "Frais : " + E(dos) + " + " + E(gar) + " = " + E(dos + gar) + ".", "Coût total : " + E(a) + "."], x: "C'est ce coût total que le TAEG exprime sous forme de taux.", hint: "intérêts (M × n − C) + assurance + frais"});
    }]);

  fam("amort", "Le tableau d'amortissement", "Intérêts du mois, capital remboursé, capital restant dû",
    "Intérêts du mois = CRD × t · capital = M − intérêts · CRD après k mois = M × (1 − (1 + t)^−(n − k)) ÷ t",
    [lvl => {
      const x = pick(TAUX), C = rnd(80, 350, 5) * 1000, a = r2(C * tm(x));
      return Q("amort", lvl, {q: "Capital restant dû de " + E(C) + ", taux de " + P(x) + ". Intérêts du mois ? (au centime)", a, suf: "€", tol: 0.02,
        steps: ["t = " + P(x) + " ÷ 12 = " + T(tm(x)) + ".", E(C) + " × " + T(tm(x)) + " = " + E2(a) + "."], x: "", hint: "intérêts = capital restant dû × taux ÷ 12"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(120, 350, 5) * 1000, M = r2(mens(C, x, n)), i1 = r2(C * tm(x)), a = r2(M - i1);
      return Q("amort", Math.max(lvl, 2), {q: "Prêt de " + E(C) + " à " + P(x) + ", mensualité " + E2(M) + ". Combien de capital la 1re mensualité rembourse-t-elle ? (au centime)", a, suf: "€", tol: 0.02,
        steps: ["Intérêts du 1er mois : " + E(C) + " × " + T(tm(x)) + " = " + E2(i1) + ".", "Capital remboursé : " + E2(M) + " − " + E2(i1) + " = " + E2(a) + "."], x: "Au début du prêt, la plus grande partie de l'échéance part en intérêts.", hint: "capital = mensualité − intérêts du mois"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(150, 350, 5) * 1000, M = mens(C, x, n), k = pick([3, 5, 7, 8, 10, 12]) * 12, t = tm(x), p = Math.pow(1 + t, -(n - k)), crd = M * (1 - p) / t, a = r0(crd);
      return Q("amort", 3, {q: "Prêt de " + E(C) + " sur " + y + " ans à " + P(x) + " (mensualité " + E2(M) + "). Capital restant dû après " + (k / 12) + " ans ? (à l'euro)", a, suf: "€", tol: tolE(a, 0.002, 30),
        steps: ["Mensualités restantes : " + n + " − " + k + " = " + (n - k) + ".", "Le capital restant dû est la valeur des mensualités restantes : CRD = M × (1 − (1 + t)^−(n − k)) ÷ t.", "(1 + t)^−" + (n - k) + " = " + fmt(p, 6) + ".", "CRD = " + E2(M) + " × " + fmt(1 - p, 6) + " ÷ " + T(t) + " = " + E(crd) + "."], x: "Capital déjà remboursé : " + E(C - crd) + " sur " + E(C) + ", soit " + P((C - crd) / C * 100, 0) + " après " + P(k / n * 100, 0) + " de la durée.", hint: "CRD = M × (1 − (1 + t)^−(n − k)) ÷ t"});
    }]);

  fam("assu", "L'assurance emprunteur", "Cotisation, quotités, indemnisation",
    "Cotisation = capital × quotité × taux ÷ 12 · indemnité décès = CRD × quotité",
    [lvl => {
      const C = rnd(100, 350, 5) * 1000, ta = pick([0.08, 0.10, 0.12, 0.15, 0.20, 0.25, 0.30, 0.36]), a = r2(C * ta / 100 / 12);
      return Q("assu", lvl, {q: "Assurance à " + P(ta) + " par an sur le capital initial de " + E(C) + ", quotité 100 %. Cotisation mensuelle ? (au centime)", a, suf: "€", tol: 0.02,
        steps: [E(C) + " × " + P(ta) + " = " + E2(C * ta / 100) + " par an.", "÷ 12 = " + E2(a) + " par mois."], x: "Sur capital initial, la cotisation est la même du début à la fin.", hint: "capital × taux ÷ 12"});
    }, lvl => {
      const C = rnd(150, 350, 5) * 1000, y = pick(ANS), t1 = pick([0.10, 0.12, 0.15]), t2 = pick([0.20, 0.25, 0.30, 0.36]), q1 = pick([50, 60, 70, 100]), q2 = q1 === 100 ? 100 : 100 - q1;
      const m1 = C * q1 / 100 * t1 / 100 / 12, m2 = C * q2 / 100 * t2 / 100 / 12, a = r0((m1 + m2) * y * 12);
      return Q("assu", Math.max(lvl, 2), {q: "Prêt de " + E(C) + " sur " + y + " ans. Emprunteur A : " + P(t1) + ", quotité " + q1 + " %. Emprunteur B : " + P(t2) + ", quotité " + q2 + " % (capital initial). Coût total de l'assurance ? (à l'euro)", a, suf: "€", tol: 2,
        steps: ["A : " + E(C) + " × " + q1 + " % × " + P(t1) + " ÷ 12 = " + E2(m1) + " par mois.", "B : " + E(C) + " × " + q2 + " % × " + P(t2) + " ÷ 12 = " + E2(m2) + " par mois.", "Total : " + E2(m1 + m2) + " × " + (y * 12) + " mois = " + E(a) + "."], x: "", hint: "Σ capital × quotité × taux ÷ 12, × nombre de mois"});
    }, lvl => {
      const x = pick(TAUX), y = pick(ANS), n = y * 12, C = rnd(150, 350, 5) * 1000, k = pick([4, 6, 8, 10]) * 12, q = pick([50, 60, 70, 100]), crd = crdApres(C, x, n, k), a = r0(crd * q / 100);
      return Q("assu", 3, {q: "Prêt de " + E(C) + " sur " + y + " ans à " + P(x) + ". Un des deux emprunteurs, assuré à " + q + " %, décède après " + (k / 12) + " ans. Combien l'assurance rembourse-t-elle ? (à l'euro)", a, suf: "€", tol: tolE(a, 0.003, 30),
        steps: ["Mensualité : " + E2(mens(C, x, n)) + ".", "Capital restant dû après " + k + " mois : M × (1 − (1 + t)^−" + (n - k) + ") ÷ t = " + E(crd) + ".", "Indemnité : " + E(crd) + " × " + q + " % = " + E(a) + "."], x: q < 100 ? "Le survivant continue de rembourser " + E(crd - a) + "." : "Le prêt est soldé.", hint: "CRD × quotité"});
    }]);

  fam("notaire", "Frais d'acquisition et plan de financement", "Droits de mutation, meubles, besoin de financement",
    "Droits = (prix − meubles) × 5,8067 % (primo) ou 6,3185 % · CSI = 0,10 % · prêt = besoins − apport",
    [lvl => {
      const prix = rnd(140, 420, 5) * 1000, primo = Math.random() < 0.4, tx = primo ? DMTO.primo : DMTO.normal, a = r0(prix * tx / 100);
      return Q("notaire", lvl, {q: "Ancien en Ille-et-Vilaine, prix " + E(prix) + ", acheteur " + (primo ? "primo-accédant (résidence principale) : taux global 5,8067 %" : "déjà propriétaire : taux global 6,3185 %") + ". Droits de mutation ? (à l'euro)", a, suf: "€", tol: 1,
        steps: [E(prix) + " × " + P(tx, 4) + " = " + E(a) + "."], x: "S'y ajoutent les émoluments du notaire, la contribution de sécurité immobilière (0,10 %) et les débours.", hint: "prix × taux global"});
    }, lvl => {
      const prix = rnd(160, 450, 5) * 1000, meub = rnd(3, 15) * 1000, primo = Math.random() < 0.4, tx = primo ? DMTO.primo : DMTO.normal, a = r0((prix - meub) * tx / 100);
      return Q("notaire", Math.max(lvl, 2), {q: "Maison ancienne à " + E(prix) + ", dont " + E(meub) + " de mobilier listé dans l'acte. Département à 5 %, acheteurs " + (primo ? "tous deux primo-accédants pour leur résidence principale" : "déjà propriétaires") + ". Droits de mutation ? (à l'euro)", a, suf: "€", tol: 1,
        steps: ["Base taxable : " + E(prix) + " − " + E(meub) + " = " + E(prix - meub) + ".", "Taux : " + (primo ? "5,8067 % (les primo-accédants échappent à la hausse)" : "6,3185 % (département à 5 %)") + ".", E(prix - meub) + " × " + P(tx, 4) + " = " + E(a) + "."], x: "Économie liée au mobilier : " + E(meub * tx / 100) + ".", hint: "(prix − meubles) × 5,8067 % ou 6,3185 %"});
    }, lvl => {
      const prix = rnd(150, 400, 5) * 1000, frais = r0(prix * pick([0.075, 0.078, 0.08])), trav = pick([0, 0, 8000, 15000, 25000]), gar = rnd(15, 35) * 100, dos = pick([0, 500, 1000]), app = rnd(10, 60) * 1000, a = prix + frais + trav + gar + dos - app;
      return Q("notaire", lvl, {q: "Prix " + E(prix) + ", frais de notaire " + E(frais) + ", travaux " + E(trav) + ", garantie " + E(gar) + ", frais de dossier " + E(dos) + ". Apport " + E(app) + ". Montant à emprunter ?", a, suf: "€", tol: 0.5,
        steps: ["Besoins : " + [prix, frais, trav, gar, dos].map(E).join(" + ") + " = " + E(prix + frais + trav + gar + dos) + ".", "Moins l'apport : " + E(prix + frais + trav + gar + dos) + " − " + E(app) + " = " + E(a) + "."], x: "Apport / prix : " + P(app / prix * 100, 1) + ". Les banques aiment que l'apport couvre au moins les frais.", hint: "besoins − apport"});
    }, lvl => {
      const d = pick([3.80, 4.50, 5.00]), a = Math.round((d * 1.0237 + 1.2) * 10000) / 10000;
      return Q("notaire", 3, {q: "Un département applique un droit de " + P(d) + ". Avec 2,37 % de frais d'assiette sur ce droit et 1,20 % de taxe communale, quel est le taux global ? (4 décimales)", a, suf: "%", tol: 0.0001,
        steps: ["Droit départemental et frais d'assiette : " + P(d) + " × 1,0237 = " + P(d * 1.0237, 4) + ".", "+ 1,20 % de taxe communale = " + P(a, 4) + "."], x: "4,50 % donne 5,8067 % ; 5 % donne 6,3185 %.", hint: "droit × 1,0237 + 1,20"});
    }]);

  fam("ptz", "Le prêt à taux zéro", "Revenu retenu, tranche, montant, mensualité",
    "Revenu = max(RFR N-2 ; coût ÷ 9) · quotient = revenu ÷ coefficient · PTZ = min(coût ; plafond) × quotité",
    [lvl => {
      const cout = rnd(160, 380, 5) * 1000, rfr = rnd(18, 70) * 1000, a = r0(Math.max(rfr, cout / 9));
      return Q("ptz", lvl, {q: "PTZ : coût de l'opération " + E(cout) + ", revenu fiscal de référence N-2 du foyer " + E(rfr) + ". Quel revenu retient-on ? (à l'euro)", a, suf: "€", tol: 1,
        steps: ["Coût ÷ 9 : " + E(cout) + " ÷ 9 = " + E(cout / 9) + ".", "On retient le plus élevé entre " + E(rfr) + " et " + E(cout / 9) + " : " + E(a) + "."], x: "", hint: "max(RFR N-2 ; coût ÷ 9)"});
    }, lvl => {
      let r, z, pers, rfr, cout;
      do { z = rnd(0, 3); pers = rnd(1, 5); cout = rnd(150, 360, 5) * 1000; rfr = rnd(15, 75) * 1000; r = ptzCalc(z, pers, "appart", rfr, cout); } while (r.tr < 0);
      return Q("ptz", Math.max(lvl, 2), {q: "PTZ en zone " + PTZ.zones[z] + ", foyer de " + pers + " personne" + (pers > 1 ? "s" : "") + ", revenu retenu " + E(r.retenu) + ". Dans quelle tranche (1 à 4) ?", a: r.tr + 1, suf: "", tol: 0,
        steps: ["Coefficient familial pour " + pers + " : " + N(r.co, 1) + ".", "Quotient : " + E(r.retenu) + " ÷ " + N(r.co, 1) + " = " + E(r.quo) + ".", "Seuils en " + PTZ.zones[z] + " : " + PTZ.seuils[z].map(E).join(" / ") + ".", "Tranche " + (r.tr + 1) + "."], x: "La tranche fixe la quotité, la durée et le différé.", hint: "quotient = revenu ÷ coefficient (1 · 1,5 · 1,8 · 2,1 · 2,4)"});
    }, lvl => {
      let r, z, pers, rfr, cout, type;
      do { z = rnd(0, 3); pers = rnd(1, 5); type = z >= 2 && Math.random() < 0.3 ? "ancien" : pick(["appart", "maison"]); cout = rnd(150, 380, 5) * 1000; rfr = rnd(15, 75) * 1000; r = ptzCalc(z, pers, type, rfr, cout); } while (r.tr < 0);
      const lib = {appart: "appartement neuf", maison: "maison neuve", ancien: "logement ancien avec travaux (≥ 25 %)"}[type];
      return Q("ptz", 3, {q: "PTZ : " + lib + " en zone " + PTZ.zones[z] + ", " + pers + " personne" + (pers > 1 ? "s" : "") + ", RFR N-2 " + E(rfr) + ", coût de l'opération " + E(cout) + ". Montant du PTZ ? (à l'euro)", a: r0(r.mont), suf: "€", tol: 1,
        steps: ["Revenu retenu : max(" + E(rfr) + " ; " + E(cout) + " ÷ 9 = " + E(cout / 9) + ") = " + E(r.retenu) + ".", "Quotient : " + E(r.retenu) + " ÷ " + N(r.co, 1) + " = " + E(r.quo) + " → tranche " + (r.tr + 1) + ".", "Coût retenu : min(" + E(cout) + " ; plafond " + E(r.plaf) + ") = " + E(r.base) + ".", "Quotité " + lib + ", tranche " + (r.tr + 1) + " : " + r.q + " %.", "PTZ : " + E(r.base) + " × " + r.q + " % = " + E(r.mont) + "."], x: "Remboursement : " + r.dur + " ans dont " + r.dif + " de différé, soit " + E2(r.mensu) + " par mois après le différé.", hint: "min(coût ; plafond) × quotité ; quotités appart 50/40/40/20, maison 30/20/20/10"});
    }, lvl => {
      const tr = rnd(0, 3), mont = rnd(15, 90) * 1000, [dur, dif] = PTZ.duree[tr], a = r2(mont / ((dur - dif) * 12));
      return Q("ptz", Math.max(lvl, 2), {q: "PTZ de " + E(mont) + " en tranche " + (tr + 1) + ". Quelle mensualité après la période de différé ? (au centime)", a, suf: "€", tol: 0.02,
        steps: ["Tranche " + (tr + 1) + " : " + dur + " ans dont " + dif + " de différé.", "Remboursement sur " + (dur - dif) + " ans = " + ((dur - dif) * 12) + " mois.", E(mont) + " ÷ " + ((dur - dif) * 12) + " = " + E2(a) + "."], x: "Sans intérêts : la mensualité est simplement le capital divisé par le nombre de mois.", hint: "durées 25/20/15/10 ans, différés 10/8/2/0"});
    }]);

  fam("ira", "Les indemnités de remboursement anticipé", "6 mois d'intérêts ou 3 % du capital restant dû",
    "IRA = min(somme remboursée × taux × 6 ÷ 12 ; 3 % × CRD avant remboursement)",
    [lvl => {
      const R = rnd(20, 200, 5) * 1000, x = pick(TAUX), a = r2(R * x / 100 / 2);
      return Q("ira", lvl, {q: "Remboursement anticipé de " + E(R) + " sur un prêt à " + P(x) + ". Combien font 6 mois d'intérêts sur cette somme ?", a, suf: "€", tol: 0.5,
        steps: [E(R) + " × " + P(x) + " × 6 ÷ 12 = " + E2(a) + "."], x: "Il faut encore comparer au plafond de 3 % du capital restant dû.", hint: "somme × taux × 6 ÷ 12"});
    }, lvl => {
      const crd = rnd(60, 300, 5) * 1000, total = Math.random() < 0.5, R = total ? crd : rnd(10, Math.floor(crd / 2000), 1) * 1000, x = lvl >= 3 ? pick([5.2, 6.1, 6.5, 7.0, 7.4]) : pick(TAUX);
      const six = R * x / 200, trois = crd * 0.03, a = r2(Math.min(six, trois));
      return Q("ira", Math.max(lvl, 2), {q: "Capital restant dû " + E(crd) + ", taux du prêt " + P(x) + ". Le client rembourse " + (total ? "tout" : E(R)) + ". IRA maximum ?", a, suf: "€", tol: 0.5,
        steps: ["6 mois d'intérêts sur la somme remboursée : " + E(R) + " × " + P(x) + " ÷ 2 = " + E2(six) + ".", "Plafond : 3 % × " + E(crd) + " = " + E2(trois) + ".", "On retient le plus petit : " + E2(a) + "."], x: "Pas d'IRA si la vente fait suite à une mutation professionnelle, un décès ou une perte d'emploi subie.", hint: "min(6 mois d'intérêts ; 3 % du CRD)"});
    }]);

  fam("relais", "Prêt relais et prêt in fine", "Montant du relais, intérêts, ce qui reste à la vente",
    "Relais = valeur × quotité − CRD · intérêts = montant × taux ÷ 12 · in fine : coût = C × taux × années",
    [lvl => {
      const C = rnd(80, 300, 5) * 1000, x = pick([3.6, 3.9, 4.1, 4.3, 4.5]), a = r2(C * x / 1200);
      return Q("relais", lvl, {q: "Prêt in fine de " + E(C) + " à " + P(x) + ". Intérêts payés chaque mois ? (au centime)", a, suf: "€", tol: 0.02,
        steps: [E(C) + " × " + P(x) + " ÷ 12 = " + E2(a) + "."], x: "Le capital est remboursé en une fois à la fin.", hint: "C × taux ÷ 12"});
    }, lvl => {
      const v = rnd(160, 480, 5) * 1000, q = pick([60, 70, 70, 80]), crd = pick([0, rnd(20, 120, 5) * 1000]), a = v * q / 100 - crd;
      return Q("relais", lvl, {q: "Bien à vendre estimé " + E(v) + ", quotité de " + q + " %, capital restant dû sur le prêt en cours " + E(crd) + ". Montant du prêt relais ?", a, suf: "€", tol: 0.5,
        steps: [E(v) + " × " + q + " % = " + E(v * q / 100) + ".", "Moins le restant dû : " + E(v * q / 100) + " − " + E(crd) + " = " + E(a) + "."], x: "", hint: "valeur × quotité − capital restant dû"});
    }, lvl => {
      const v = rnd(200, 450, 5) * 1000, crd = rnd(30, 120, 5) * 1000, rel = v * 0.7 - crd, vente = v - rnd(10, 50, 5) * 1000, a = vente - crd - rel;
      return Q("relais", 3, {q: "Relais calculé à 70 % d'une estimation de " + E(v) + " (prêt en cours " + E(crd) + "). Le bien se vend finalement " + E(vente) + ". Que reste-t-il au client après avoir remboursé le prêt en cours et le relais ?", a, suf: "€", tol: 0.5,
        steps: ["Relais : " + E(v) + " × 70 % − " + E(crd) + " = " + E(rel) + ".", "À la vente : " + E(vente) + " − " + E(crd) + " − " + E(rel) + " = " + E(a) + "."], x: "Une estimation prudente protège le client si la vente se fait moins cher.", hint: "prix de vente − restant dû − relais"});
    }, lvl => {
      const C = rnd(80, 250, 5) * 1000, x = pick([3.6, 3.9, 4.1, 4.3]), y = pick([10, 12, 15, 20]), a = r0(C * x / 100 * y), am = r0(mens(C, x, y * 12) * y * 12 - C);
      return Q("relais", 3, {q: "Prêt in fine de " + E(C) + " à " + P(x) + " sur " + y + " ans. Coût total des intérêts ? (à l'euro)", a, suf: "€", tol: 1,
        steps: ["Intérêts annuels : " + E(C) + " × " + P(x) + " = " + E(C * x / 100) + ".", "Sur " + y + " ans : " + E(a) + "."], x: "En amortissable, le même prêt coûterait environ " + E(am) + " d'intérêts.", hint: "C × taux × années"});
    }]);

  fam("variable", "Taux variable et révision", "Taux capé, nouvelle mensualité après révision",
    "Taux révisé = départ + variation, limité par le cap · nouvelle M = CRD × t' ÷ (1 − (1 + t')^−(mois restants))",
    [lvl => {
      const d = pick([3.1, 3.3, 3.5, 3.7]), cap = pick([1, 1.5, 2]), v = pick([0.4, 0.8, 1.2, 1.6, 2.2, 2.8]), a = r2(d + Math.min(v, cap));
      return Q("variable", Math.max(lvl, 2), {q: "Prêt capé +" + N(cap, 1) + " / −" + N(cap, 1) + " avec un taux de départ de " + P(d) + ". L'indice monte de " + N(v, 1) + " point. Nouveau taux ?", a, suf: "%", tol: 0.001,
        steps: ["Hausse de l'indice : " + N(v, 1) + " point ; cap : " + N(cap, 1) + " point.", "Hausse retenue : min(" + N(v, 1) + " ; " + N(cap, 1) + ") = " + N(Math.min(v, cap), 1) + ".", P(d) + " + " + N(Math.min(v, cap), 1) + " = " + P(a) + "."], x: "", hint: "départ + min(variation ; cap)"});
    }, lvl => {
      const x1 = pick([3.2, 3.4, 3.6]), x2 = r2(x1 + pick([0.5, 0.8, 1.0, -0.4])), y = pick([20, 25]), n = y * 12, k = pick([1, 2, 3]) * 12, C = rnd(150, 300, 5) * 1000;
      const crd = crdApres(C, x1, n, k), M2 = mens(crd, x2, n - k), a = r2(M2);
      return Q("variable", 3, {q: "Prêt variable de " + E(C) + " sur " + y + " ans à " + P(x1) + ". Après " + (k / 12) + " an" + (k > 12 ? "s" : "") + ", le taux passe à " + P(x2) + " et la durée ne change pas. Nouvelle mensualité ? (au centime)", a, suf: "€", tol: tolE(a, 0.002, 1),
        steps: ["Mensualité de départ : " + E2(mens(C, x1, n)) + ".", "Capital restant dû après " + k + " mois : " + E(crd) + ".", "Nouvelle mensualité sur " + (n - k) + " mois à " + P(x2) + " : " + E(crd) + " × t' ÷ (1 − (1 + t')^−" + (n - k) + ") = " + E2(M2) + "."], x: "Écart : " + (M2 >= mens(C, x1, n) ? "+" : "−") + E2(Math.abs(M2 - mens(C, x1, n))) + " par mois.", hint: "CRD, puis mensualité sur la durée restante au nouveau taux"});
    }]);

  fam("rachat", "Renégociation et rachat", "Gain mensuel, gain net après IRA et frais",
    "Gain = (ancienne M − nouvelle M) × mois restants − IRA − frais",
    [lvl => {
      const crd = rnd(120, 280, 5) * 1000, m = pick([12, 15, 18, 20]) * 12, xo = pick([4.6, 4.9, 5.2, 5.5]), xn = pick([3.5, 3.7, 3.9]), Mo = mens(crd, xo, m), Mn = mens(crd, xn, m), a = r2(Mo - Mn);
      return Q("rachat", Math.max(lvl, 2), {q: "Capital restant dû " + E(crd) + ", " + m + " mois restants. Taux actuel " + P(xo) + ", taux proposé " + P(xn) + ". Baisse de mensualité ? (au centime)", a, suf: "€", tol: 0.5,
        steps: ["Mensualité actuelle sur " + m + " mois à " + P(xo) + " : " + E2(Mo) + ".", "Nouvelle mensualité à " + P(xn) + " : " + E2(Mn) + ".", "Baisse : " + E2(a) + " par mois."], x: "", hint: "mensualité du CRD à l'ancien taux − au nouveau"});
    }, lvl => {
      const crd = rnd(120, 280, 5) * 1000, m = pick([12, 15, 18, 20]) * 12, xo = pick([4.6, 4.9, 5.2, 5.5]), xn = pick([3.5, 3.7, 3.9]), Mo = mens(crd, xo, m), Mn = mens(crd, xn, m);
      const ira = Math.min(crd * xo / 200, crd * 0.03), frais = rnd(15, 40) * 100, brut = (Mo - Mn) * m, a = r0(brut - ira - frais);
      return Q("rachat", 3, {q: "Rachat externe : CRD " + E(crd) + ", " + m + " mois restants, taux actuel " + P(xo) + ", nouveau taux " + P(xn) + ". IRA au maximum légal, nouveaux frais (dossier + garantie) " + E(frais) + ". Gain net ? (à l'euro)", a, suf: "€", tol: tolE(a, 0.003, 20),
        steps: ["Mensualités : " + E2(Mo) + " avant, " + E2(Mn) + " après. Gain brut : " + E2(Mo - Mn) + " × " + m + " = " + E(brut) + ".", "IRA : min(" + E(crd) + " × " + P(xo) + " ÷ 2 = " + E(crd * xo / 200) + " ; 3 % = " + E(crd * 0.03) + ") = " + E(ira) + ".", "Gain net : " + E(brut) + " − " + E(ira) + " − " + E(frais) + " = " + E(a) + "."], x: a > 0 ? "L'opération est rentable." : "L'opération n'est pas rentable.", hint: "(ancienne M − nouvelle M) × mois − IRA − frais"});
    }]);

  fam("duree", "Trouver la durée", "Nombre de mensualités pour une mensualité donnée",
    "n = −ln(1 − C × t ÷ M) ÷ ln(1 + t)",
    [lvl => {
      const x = pick(TAUX), C = rnd(120, 300, 5) * 1000, M = rnd(Math.ceil(C * x / 1200 / 10) + 20, Math.ceil(C * x / 1200 / 10) + 90) * 10, t = tm(x), n = -Math.log(1 - C * t / M) / Math.log(1 + t), a = Math.ceil(n - 1e-9);
      return Q("duree", 3, {q: "Prêt de " + E(C) + " à " + P(x) + ", le client veut payer au plus " + E(M) + " par mois (hors assurance). Combien de mensualités faut-il au minimum ? (nombre entier)", a, suf: "mois", tol: 0,
        steps: ["t = " + T(t) + ". Intérêts du 1er mois : " + E2(C * t) + " (la mensualité doit les dépasser).", "C × t ÷ M = " + fmt(C * t / M, 6) + ".", "n = −ln(1 − " + fmt(C * t / M, 6) + ") ÷ ln(" + T(1 + t) + ") = " + fmt(n, 2) + ".", "On arrondit au-dessus : " + a + " mois, soit " + Math.floor(a / 12) + " ans et " + (a % 12) + " mois."], x: a > 300 ? "Au-delà de 300 mois, on dépasse les 25 ans du HCSF." : "", hint: "n = −ln(1 − C × t ÷ M) ÷ ln(1 + t)"});
    }]);

  fam("locatif", "Investissement locatif", "Rendement brut et net, cash-flow",
    "Rendement brut = loyer × 12 ÷ prix · cash-flow = loyer − mensualité − charges",
    [lvl => {
      const prix = rnd(80, 260, 5) * 1000, loy = rnd(380, 1100, 10), a = Math.round(loy * 12 / prix * 1000) / 10;
      return Q("locatif", lvl, {q: "Bien acheté " + E(prix) + ", loué " + E(loy) + " par mois. Rendement brut ? (1 décimale)", a, suf: "%", tol: 0.05,
        steps: ["Loyers annuels : " + E(loy) + " × 12 = " + E(loy * 12) + ".", E(loy * 12) + " ÷ " + E(prix) + " = " + P(loy * 12 / prix * 100, 2) + "."], x: "", hint: "loyer × 12 ÷ prix"});
    }, lvl => {
      const loy = rnd(400, 1100, 10), m = rnd(450, 1200, 5), ch = rnd(40, 160, 5), a = loy - m - ch;
      return Q("locatif", lvl, {q: "Loyer " + E(loy) + ", mensualité du prêt " + E(m) + " assurance comprise, charges non récupérables et taxe foncière " + E(ch) + " par mois. Cash-flow mensuel ?", a, suf: "€", tol: 0.5,
        steps: [E(loy) + " − " + E(m) + " − " + E(ch) + " = " + E(a) + "."], x: a < 0 ? "Négatif : le client devra compléter chaque mois." : "Positif : l'opération s'autofinance.", hint: "loyer − mensualité − charges"});
    }, lvl => {
      const prix = rnd(90, 220, 5) * 1000, frais = r0(prix * 0.08), loy = rnd(420, 1000, 10), chA = rnd(8, 25) * 100, a = Math.round((loy * 12 - chA) / (prix + frais) * 1000) / 10;
      return Q("locatif", 3, {q: "Prix " + E(prix) + " + frais " + E(frais) + ". Loyer " + E(loy) + " par mois, charges annuelles non récupérables (taxe foncière, copropriété, assurance) " + E(chA) + ". Rendement net de charges sur le coût total ? (1 décimale)", a, suf: "%", tol: 0.05,
        steps: ["Loyers nets : " + E(loy * 12) + " − " + E(chA) + " = " + E(loy * 12 - chA) + ".", "Coût total : " + E(prix + frais) + ".", E(loy * 12 - chA) + " ÷ " + E(prix + frais) + " = " + P((loy * 12 - chA) / (prix + frais) * 100, 2) + "."], x: "Avant impôts et vacance locative.", hint: "(loyers annuels − charges) ÷ (prix + frais)"});
    }]);

  fam("differe", "Différé d'amortissement", "Différé partiel, différé total, intérêts capitalisés",
    "Partiel : intérêts = C × t · total : capital après k mois = C × (1 + t)^k",
    [lvl => {
      const x = pick(TAUX), C = rnd(120, 320, 5) * 1000, a = r2(C * tm(x));
      return Q("differe", Math.max(lvl, 2), {q: "Différé partiel sur un prêt de " + E(C) + " à " + P(x) + ". Que paie le client chaque mois pendant le différé, hors assurance ?", a, suf: "€", tol: 0.02,
        steps: ["En différé partiel, seuls les intérêts sont payés : " + E(C) + " × " + T(tm(x)) + " = " + E2(a) + "."], x: "", hint: "C × taux ÷ 12"});
    }, lvl => {
      const x = pick(TAUX), C = rnd(100, 300, 5) * 1000, k = pick([6, 12, 18, 24]), t = tm(x), cap = C * Math.pow(1 + t, k), a = r0(cap);
      return Q("differe", 3, {q: "Différé total de " + k + " mois sur " + E(C) + " à " + P(x) + ", intérêts capitalisés chaque mois. Capital dû à la fin du différé ? (à l'euro)", a, suf: "€", tol: 2,
        steps: ["t = " + T(t) + ".", "Capital × (1 + t)^" + k + " = " + E(C) + " × " + fmt(Math.pow(1 + t, k), 6) + " = " + E(cap) + "."], x: "Intérêts capitalisés : " + E(cap - C) + ", à rembourser en plus.", hint: "C × (1 + t)^k"});
    }]);

  /* ---------- dossier complet ---------- */
  function dossier() {
    const couple = Math.random() < 0.7, r1 = rnd(1700, 3600, 50), r2_ = couple ? rnd(1500, 3200, 50) : 0, rev = r1 + r2_;
    const ch = pick([0, 0, 140, 190, 260]), meub = pick([0, 0, 5000, 8000]), primo = Math.random() < 0.5, tx = primo ? DMTO.primo : DMTO.normal;
    const x = pick(TAUX), y = pick([20, 25]), n = y * 12, ta = pick([0.12, 0.18, 0.25, 0.30]), q1 = couple ? pick([50, 60, 100]) : 100, q2 = couple ? (q1 === 100 ? 100 : 100 - q1) : 0;
    // prêt visé autour de la capacité (de 80 % à 106 %), pour des dossiers réalistes, parfois limites
    const cible = (rev * 0.35 - ch) / (fac(x, n) + (q1 + q2) / 100 * ta / 1200) * (0.80 + Math.random() * 0.26);
    const gar = rnd(20, 35) * 100, trav = pick([0, 0, 10000, 20000]), app = rnd(15, 45) * 1000;
    const prix = Math.max(90000, Math.round((cible + app - gar - trav + meub * tx / 100) / (1 + tx / 100 + 0.012) / 5000) * 5000);
    const dm = r0((prix - meub) * tx / 100), autres = r0(prix * 0.012), besoin = prix + dm + autres + gar + trav - app;
    const C = Math.round(besoin / 100) * 100, M = r2(mens(C, x, n));
    const ass = r2(C * (q1 + q2) / 100 * ta / 1200), tot = r2(M + ass), eff = Math.round((tot + ch) / rev * 1000) / 10, rav = r2(rev - tot - ch), cout = r0(M * n - C + ass * n);
    const qui = couple ? "Un couple (" + E(r1) + " + " + E(r2_) + " de revenus nets)" : "Une personne seule (" + E(r1) + " de revenus nets)";
    const ctx = qui + (ch ? ", avec un crédit auto de " + E(ch) + " par mois," : "") + " achète un logement ancien en Ille-et-Vilaine à " + E(prix) + (meub ? " (dont " + E(meub) + " de mobilier listé)" : "") + ". " + (primo ? "Primo-accédant" + (couple ? "s" : "") + " pour la résidence principale." : "Déjà propriétaire" + (couple ? "s" : "") + " auparavant.");
    const D = "Dossier · ";
    const qs = [
      Q("dossier", 3, {q: D + ctx + " Étape 1 : montant des droits de mutation ? (à l'euro)", a: dm, suf: "€", tol: 1, steps: ["Base : " + E(prix) + (meub ? " − " + E(meub) + " = " + E(prix - meub) : "") + ".", "Taux : " + P(tx, 4) + (primo ? " (primo-accédant, pas de hausse)" : " (département à 5 %)") + ".", "Droits : " + E(dm) + "."], x: "", hint: "(prix − meubles) × 5,8067 % ou 6,3185 %"}),
      Q("dossier", 3, {q: D + "Droits de mutation " + E(dm) + ", autres frais de notaire " + E(autres) + ", garantie " + E(gar) + (trav ? ", travaux " + E(trav) : "") + ", apport " + E(app) + ". Étape 2 : montant à emprunter (prix " + E(prix) + ") ?", a: besoin, suf: "€", tol: 0.5, steps: ["Besoins : " + [prix, dm, autres, gar].concat(trav ? [trav] : []).map(E).join(" + ") + " = " + E(besoin + app) + ".", "− apport " + E(app) + " = " + E(besoin) + "."], x: "On arrondit le prêt à " + E(C) + " pour la suite.", hint: "besoins − apport"}),
      Q("dossier", 3, {q: D + "Prêt de " + E(C) + " sur " + y + " ans à " + P(x) + ". Étape 3 : mensualité hors assurance ? (au centime)", a: M, suf: "€", tol: 0.5, steps: mensSteps(C, x, n).steps, x: "", hint: "M = C × t ÷ (1 − (1 + t)^−n)"}),
      Q("dossier", 3, {q: D + "Assurance " + P(ta) + " par an sur le capital initial de " + E(C) + (couple ? ", quotités " + q1 + " % / " + q2 + " %" : ", quotité 100 %") + ". Étape 4 : cotisation mensuelle ? (au centime)", a: ass, suf: "€", tol: 0.02, steps: ["Capital assuré : " + E(C) + " × " + (q1 + q2) + " % = " + E(C * (q1 + q2) / 100) + ".", "× " + P(ta) + " ÷ 12 = " + E2(ass) + "."], x: "", hint: "capital × quotités × taux ÷ 12"}),
      Q("dossier", 3, {q: D + "Mensualité " + E2(M) + " + assurance " + E2(ass) + (ch ? ", crédit auto " + E(ch) : "") + ", revenus " + E(rev) + ". Étape 5 : taux d'effort ? (1 décimale)", a: eff, suf: "%", tol: 0.1, steps: ["Charges : " + E2(tot) + (ch ? " + " + E(ch) + " = " + E2(tot + ch) : "") + ".", "÷ " + E(rev) + " = " + P((tot + ch) / rev * 100, 2) + "."], x: eff <= 35 ? "Conforme au HCSF (35 % maximum)." : "Au-dessus de 35 % : il faudra une dérogation, un apport plus fort ou un crédit soldé.", hint: "charges ÷ revenus"}),
      Q("dossier", 3, {q: D + "Étape 6 : reste à vivre après l'achat ? (revenus " + E(rev) + ", charges de crédit " + E2(tot + ch) + ")", a: rav, suf: "€", tol: 0.5, steps: [E(rev) + " − " + E2(tot + ch) + " = " + E2(rav) + "."], x: "", hint: "revenus − charges"}),
      Q("dossier", 3, {q: D + "Étape 7 : coût total du crédit (intérêts + assurance sur " + y + " ans), avec M = " + E2(M) + " et assurance " + E2(ass) + " par mois ? (à l'euro)", a: cout, suf: "€", tol: 2, steps: ["Intérêts : " + E2(M) + " × " + n + " − " + E(C) + " = " + E(M * n - C) + ".", "Assurance : " + E2(ass) + " × " + n + " = " + E(ass * n) + ".", "Total : " + E(cout) + " (hors frais de garantie)."], x: "", hint: "M × n − C + assurance × n"})
    ];
    return {ctx, qs};
  }

  function serie(nb, lvl, famIds) {
    const pool = F.filter(f => !famIds || famIds.includes(f.id)), out = [];
    let bag = [];
    for (let i = 0; i < nb; i++) { if (!bag.length) bag = pool.slice().sort(() => Math.random() - 0.5); out.push(gen(bag.pop().id, lvl)); }
    return out;
  }
  function gen(famId, lvl) {
    const f = F.find(x => x.id === famId), g = f.gens;
    // niveau 1 : premières variantes ; 2 : toutes sauf les plus dures ; 3 : toutes, en privilégiant les dernières
    let list = g.map((fn, i) => i);
    if (lvl === 1) list = list.slice(0, Math.max(1, Math.ceil(g.length / 2)));
    if (lvl === 3 && g.length > 1) list = list.slice(Math.floor(g.length / 2));
    return g[pick(list)](lvl);
  }
  const API = {families: F, gen, serie, dossier, mens, capital, crdApres, ptzCalc, fmt};
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.ImmoCalc = API;
})(typeof window !== "undefined" ? window : this);
