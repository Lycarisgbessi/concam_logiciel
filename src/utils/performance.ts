import type { UniteId } from '../types/concam';
import type { AppDataSnapshot } from './stateEngine';
import { calculateExecutionRate, computeGlobalFinanceSummary, formatGNF, getDaysUntilDate } from './businessRules';
import { getUnite, UNITES } from '../config/unites';

export type KpiTone = 'good' | 'warn' | 'bad' | 'neutral';

export interface UniteKpi {
  label: string;
  value: string;
  tone: KpiTone;
}

export interface PerformanceReport {
  unite: UniteId;
  nom: string;
  court: string;
  couleur: string;
  kpis: UniteKpi[];
  pointsForts: string[];
  alertes: string[];
  financier: {
    entrees: number;
    sorties: number;
    solde: number;
  };
}

function caisseOf(snapshot: AppDataSnapshot, unite: UniteId) {
  const rows = snapshot.caisse.filter((c) => c.unite === unite);
  const entrees = rows.filter((c) => c.type === 'Entrée').reduce((s, c) => s + c.montant, 0);
  const sorties = rows.filter((c) => c.type === 'Sortie').reduce((s, c) => s + c.montant, 0);
  return { rows, entrees, sorties, solde: entrees - sorties };
}

function baseReport(snapshot: AppDataSnapshot, unite: UniteId): PerformanceReport {
  const meta = getUnite(unite);
  const caisse = caisseOf(snapshot, unite);
  return {
    unite,
    nom: meta.nom,
    court: meta.court,
    couleur: meta.couleur,
    kpis: [],
    pointsForts: [],
    alertes: [],
    financier: { entrees: caisse.entrees, sorties: caisse.sorties, solde: caisse.solde },
  };
}

function buildProduction(snapshot: AppDataSnapshot, ref: Date): PerformanceReport {
  const r = baseReport(snapshot, 'production');
  const commandes = snapshot.orders.filter((o) => o.poleId === 'impression');
  const actives = commandes.filter((o) => !['CLÔTURÉE', 'ANNULÉE', 'PERDUE'].includes(o.statut));
  const tauxMoyen = actives.length
    ? Math.round(actives.reduce((s, o) => s + calculateExecutionRate(o.etapesExecution), 0) / actives.length)
    : 0;
  const articles = snapshot.stockArticles.filter((a) => (a.compartiment ?? 'production') === 'production');
  const sousSeuil = articles.filter((a) => a.quantiteActuelle <= a.seuilMini);
  const valeurStock = articles.reduce((s, a) => s + a.quantiteActuelle * a.prixUnitaireGNF, 0);
  const projets = snapshot.uniteProjets.filter((p) => p.unite === 'production');
  const enRetard = projets.filter((p) => {
    const days = getDaysUntilDate(p.datePrevue, ref);
    return p.statut !== 'TERMINÉ' && p.statut !== 'LIVRÉ' && days !== null && days < 0;
  });
  const mouvements = snapshot.stockMovements.filter((m) => (m.compartiment ?? 'production') === 'production');

  r.kpis = [
    { label: 'Commandes actives', value: String(actives.length), tone: actives.length ? 'neutral' : 'good' },
    { label: 'Taux d\'exécution moyen', value: `${tauxMoyen} %`, tone: tauxMoyen >= 80 ? 'good' : tauxMoyen >= 50 ? 'warn' : 'bad' },
    { label: 'Solde caisse', value: formatGNF(r.financier.solde), tone: r.financier.solde >= 0 ? 'good' : 'bad' },
    { label: 'Articles en stock', value: String(articles.length), tone: 'neutral' },
    { label: 'Valeur du stock', value: formatGNF(valeurStock), tone: 'neutral' },
    { label: 'Alertes seuil', value: String(sousSeuil.length), tone: sousSeuil.length ? 'bad' : 'good' },
    { label: 'Projets en cours', value: String(projets.filter((p) => p.statut === 'EN COURS').length), tone: 'neutral' },
    { label: 'Mouvements de stock', value: String(mouvements.length), tone: 'neutral' },
  ];
  if (tauxMoyen >= 80 && actives.length) r.pointsForts.push(`Exécution atelier solide (${tauxMoyen} % moyen sur ${actives.length} commande(s) active(s)).`);
  if (r.financier.solde > 0) r.pointsForts.push(`Caisse de production positive : ${formatGNF(r.financier.solde)}.`);
  if (sousSeuil.length) r.alertes.push(`Matières sous le seuil mini : ${sousSeuil.map((a) => `${a.designation} (${a.quantiteActuelle} ${a.unite})`).join(', ')} — réapprovisionnement requis.`);
  if (enRetard.length) r.alertes.push(`${enRetard.length} projet(s) de production en retard sur l'échéance prévue.`);
  const sansEcheance = projets.filter((p) => !p.datePrevue && p.statut !== 'TERMINÉ' && p.statut !== 'LIVRÉ');
  if (sansEcheance.length) r.alertes.push(`${sansEcheance.length} projet(s) sans échéance définie — planification incomplète.`);
  if (!actives.length && !projets.length) r.alertes.push('Aucune commande ni projet actif dans l\'unité de production.');
  return r;
}

function buildMedia(snapshot: AppDataSnapshot): PerformanceReport {
  const r = baseReport(snapshot, 'media');
  const parutions = snapshot.parutions;
  const insertions = parutions.filter((p) => p.prestation === 'insertion_pub');
  const interviews = parutions.filter((p) => p.prestation === 'interview');
  const publiees = parutions.filter((p) => p.statut === 'PUBLIÉE' || p.statut === 'FACTURÉE' || p.statut === 'PAYÉE');
  const nonFacturees = parutions.filter((p) => p.statut === 'PUBLIÉE');
  const caParutions = parutions.filter((p) => p.statut === 'PAYÉE').reduce((s, p) => s + p.montant, 0);
  const exemplaires = snapshot.mediaVentes.reduce((s, v) => s + v.quantite, 0);
  const caVentes = snapshot.mediaVentes.reduce((s, v) => s + v.montant, 0);
  const projets = snapshot.uniteProjets.filter((p) => p.unite === 'media');

  r.kpis = [
    { label: 'Parutions totales', value: String(parutions.length), tone: 'neutral' },
    { label: 'Insertions publicitaires', value: String(insertions.length), tone: insertions.length ? 'good' : 'warn' },
    { label: 'Interviews réalisées', value: String(interviews.length), tone: interviews.length ? 'good' : 'warn' },
    { label: 'Exemplaires vendus', value: String(exemplaires), tone: exemplaires ? 'good' : 'warn' },
    { label: 'CA parutions (payé)', value: formatGNF(caParutions), tone: caParutions ? 'good' : 'warn' },
    { label: 'CA ventes magazine', value: formatGNF(caVentes), tone: caVentes ? 'good' : 'warn' },
    { label: 'Solde caisse média', value: formatGNF(r.financier.solde), tone: r.financier.solde >= 0 ? 'good' : 'bad' },
    { label: 'Projets média en cours', value: String(projets.filter((p) => p.statut === 'EN COURS').length), tone: 'neutral' },
  ];
  if (publiees.length >= insertions.length && insertions.length) r.pointsForts.push(`${insertions.length} insertion(s) pub gérée(s) sur Réussite Magazine, Info Pro et les médias web.`);
  if (exemplaires) r.pointsForts.push(`${exemplaires} exemplaire(s) de magazine vendu(s) pour ${formatGNF(caVentes)}.`);
  if (nonFacturees.length) r.alertes.push(`${nonFacturees.length} parution(s) publiée(s) mais pas encore facturée(s) : ${nonFacturees.map((p) => p.titre).join(', ')}.`);
  if (!parutions.length) r.alertes.push('Aucune parution enregistrée — le pipeline média est vide.');
  return r;
}

function buildNettoyage(snapshot: AppDataSnapshot, ref: Date): PerformanceReport {
  const r = baseReport(snapshot, 'nettoyage');
  const missions = snapshot.missionsNettoyage;
  const payees = missions.filter((m) => m.statut === 'PAYÉE');
  const aFacturer = missions.filter((m) => m.statut === 'TERMINÉE');
  const caMissions = payees.reduce((s, m) => s + m.montant, 0);
  const equipements = snapshot.equipements.filter((e) => e.unite === 'nettoyage' && e.etat !== 'Réformé');
  const amortMensuel = equipements.reduce((s, e) => s + e.prixAchat / e.dureeAmortissementMois, 0);
  const moisEcoules = (e: typeof equipements[number]) =>
    Math.max(0, Math.min(e.dureeAmortissementMois, Math.round((ref.getTime() - new Date(e.dateAcquisition.split('/').reverse().join('-')).getTime()) / (1000 * 60 * 60 * 24 * 30))));
  const valeurNette = equipements.reduce((s, e) => s + Math.max(0, e.prixAchat - e.prixAchat * (moisEcoules(e) / e.dureeAmortissementMois)), 0);
  const amortis = equipements.filter((e) => moisEcoules(e) >= e.dureeAmortissementMois);
  const articles = snapshot.stockArticles.filter((a) => (a.compartiment ?? 'production') === 'nettoyage');
  const sousSeuil = articles.filter((a) => a.quantiteActuelle <= a.seuilMini);

  r.kpis = [
    { label: 'Missions totales', value: String(missions.length), tone: 'neutral' },
    { label: 'Missions payées', value: String(payees.length), tone: payees.length ? 'good' : 'warn' },
    { label: 'CA missions (payé)', value: formatGNF(caMissions), tone: caMissions ? 'good' : 'warn' },
    { label: 'Équipements actifs', value: String(equipements.length), tone: 'neutral' },
    { label: 'Valeur nette comptable', value: formatGNF(valeurNette), tone: 'neutral' },
    { label: 'Amortissement mensuel', value: formatGNF(amortMensuel), tone: 'neutral' },
    { label: 'Solde caisse', value: formatGNF(r.financier.solde), tone: r.financier.solde >= 0 ? 'good' : 'bad' },
    { label: 'Produits sous seuil', value: String(sousSeuil.length), tone: sousSeuil.length ? 'bad' : 'good' },
  ];
  if (payees.length) r.pointsForts.push(`${payees.length} mission(s) exécutée(s) et payée(s) pour ${formatGNF(caMissions)}.`);
  if (equipements.length) r.pointsForts.push(`Parc matériel suivi : ${equipements.length} équipement(s), valeur nette ${formatGNF(valeurNette)}.`);
  if (aFacturer.length) r.alertes.push(`${aFacturer.length} mission(s) terminée(s) non facturée(s) : ${aFacturer.map((m) => m.site).join(', ')}.`);
  if (amortis.length) r.alertes.push(`Amortissement terminé pour : ${amortis.map((e) => e.nom).join(', ')} — renouvellement à planifier.`);
  if (sousSeuil.length) r.alertes.push(`Produits de nettoyage sous le seuil : ${sousSeuil.map((a) => a.designation).join(', ')}.`);
  if (!missions.length) r.alertes.push('Aucune mission enregistrée — créer la première mission pour démarrer le suivi.');
  return r;
}

function buildVenteLocation(snapshot: AppDataSnapshot, ref: Date): PerformanceReport {
  const r = baseReport(snapshot, 'vente_location');
  const catalogue = snapshot.catalogue;
  const itemsVente = catalogue.filter((c) => c.mode === 'Vente');
  const itemsLocation = catalogue.filter((c) => c.mode === 'Location');
  const transactions = snapshot.transactions;
  const ventes = transactions.filter((t) => t.type === 'Vente');
  const locations = transactions.filter((t) => t.type === 'Location');
  const ventesInternes = ventes.filter((t) => t.interne);
  const locationsActives = locations.filter((t) => t.statut === 'LOUÉ');
  const echues = locationsActives.filter((t) => {
    const days = getDaysUntilDate(t.dateFin, ref);
    return days !== null && days < 0;
  });
  const caVentes = ventes.reduce((s, t) => s + t.montant, 0);
  const caLocations = locations.reduce((s, t) => s + t.montant, 0);
  const sousSeuil = catalogue.filter((c) => c.mode === 'Vente' && c.quantiteStock <= c.seuilMini);

  r.kpis = [
    { label: 'Catalogue vente', value: String(itemsVente.length), tone: 'neutral' },
    { label: 'Catalogue location', value: String(itemsLocation.length), tone: 'neutral' },
    { label: 'Ventes réalisées', value: String(ventes.length), tone: ventes.length ? 'good' : 'warn' },
    { label: '… dont ventes internes', value: String(ventesInternes.length), tone: 'neutral' },
    { label: 'Locations actives', value: String(locationsActives.length), tone: locationsActives.length ? 'neutral' : 'warn' },
    { label: 'Locations échues', value: String(echues.length), tone: echues.length ? 'bad' : 'good' },
    { label: 'CA ventes', value: formatGNF(caVentes), tone: caVentes ? 'good' : 'warn' },
    { label: 'CA locations', value: formatGNF(caLocations), tone: caLocations ? 'good' : 'warn' },
    { label: 'Solde caisse', value: formatGNF(r.financier.solde), tone: r.financier.solde >= 0 ? 'good' : 'bad' },
  ];
  if (ventesInternes.length) r.pointsForts.push(`${ventesInternes.length} vente(s) interne(s) aux autres unités (l'agence se vend à elle-même) pour ${formatGNF(ventesInternes.reduce((s, t) => s + t.montant, 0))}.`);
  if (locationsActives.length) r.pointsForts.push(`${locationsActives.length} location(s) en cours générant ${formatGNF(caLocations)} de revenus.`);
  if (echues.length) r.alertes.push(`Locations NON retournées après échéance : ${echues.map((t) => `${t.itemNom} (${t.destinataire})`).join(', ')} — relancer les détenteurs.`);
  if (sousSeuil.length) r.alertes.push(`Articles de vente sous le seuil : ${sousSeuil.map((c) => c.nom).join(', ')}.`);
  if (!catalogue.length) r.alertes.push('Catalogue vide — répertorier les articles à vendre ou louer.');
  return r;
}

function buildAgence(snapshot: AppDataSnapshot, ref: Date): PerformanceReport {
  const r = baseReport(snapshot, 'agence');
  const finance = computeGlobalFinanceSummary({
    orders: snapshot.orders,
    encaissements: snapshot.encaissements,
    depenses: snapshot.depenses,
    recurringCharges: snapshot.recurringCharges,
    employees: snapshot.employees,
    missions: snapshot.missions,
  });
  const soldesUnites = UNITES.filter((u) => u.id !== 'agence').map((u) => ({
    unite: u.id,
    solde: caisseOf(snapshot, u.id).solde,
  }));
  const totalCaisses = soldesUnites.reduce((s, u) => s + u.solde, 0);
  const projetsParUnite = UNITES.filter((u) => u.id !== 'agence').map((u) => ({
    unite: u.court,
    count: snapshot.uniteProjets.filter((p) => p.unite === u.id && p.statut !== 'TERMINÉ' && p.statut !== 'LIVRÉ').length,
  }));
  const commandesActives = snapshot.orders.filter((o) => !['CLÔTURÉE', 'ANNULÉE', 'PERDUE'].includes(o.statut)).length;

  r.kpis = [
    { label: 'Trésorerie générale', value: formatGNF(finance.soldeNetTresorerie), tone: finance.soldeNetTresorerie >= 0 ? 'good' : 'bad' },
    { label: 'Total encaissements clients', value: formatGNF(finance.totalEntrees), tone: 'neutral' },
    { label: 'Reste à encaisser', value: formatGNF(finance.totalResteAEncaisser), tone: finance.totalResteAEncaisser > 0 ? 'warn' : 'good' },
    { label: 'Marge brute cumulée projets', value: formatGNF(finance.margeBruteCumuleeProjets), tone: finance.margeBruteCumuleeProjets >= 0 ? 'good' : 'bad' },
    { label: 'Commandes actives', value: String(commandesActives), tone: 'neutral' },
    { label: 'Caisses des 4 unités', value: formatGNF(totalCaisses), tone: totalCaisses >= 0 ? 'good' : 'bad' },
    ...projetsParUnite.map((p) => ({ label: `Projets ${p.unite}`, value: String(p.count), tone: 'neutral' as KpiTone })),
  ];
  if (finance.soldeNetTresorerie >= 0) r.pointsForts.push(`Trésorerie générale positive : ${formatGNF(finance.soldeNetTresorerie)}.`);
  for (const u of soldesUnites) {
    const meta = getUnite(u.unite);
    if (u.solde < 0) r.alertes.push(`${meta.court} : caisse négative (${formatGNF(u.solde)}) — arbitrage financier requis.`);
  }
  if (finance.totalDepensesEnAttenteValidation > 0) r.alertes.push(`${formatGNF(finance.totalDepensesEnAttenteValidation)} de dépenses en attente de validation.`);
  return r;
}

/** Rapports de performance de toutes les unités + vue consolidée Agence. */
export function buildPerformanceReports(snapshot: AppDataSnapshot, ref: Date = new Date()): PerformanceReport[] {
  return [buildAgence(snapshot, ref), buildProduction(snapshot, ref), buildMedia(snapshot), buildNettoyage(snapshot, ref), buildVenteLocation(snapshot, ref)];
}
