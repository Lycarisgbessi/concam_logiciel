import { jsPDF } from 'jspdf';
import type { Client, CommercialDocument } from '../types/concam';
import { AGENCY_IDENTITY } from '../data/seedData';
import { formatGNF } from './businessRules';

const NAVY: [number, number, number] = [3, 58, 95];
const RED: [number, number, number] = [147, 25, 22];

const UNITS_FR: [string, string][] = [
  ['un', 'dix'],
  ['deux', 'vingt'],
  ['trois', 'trente'],
  ['quatre', 'quarante'],
  ['cinq', 'cinquante'],
  ['six', 'soixante'],
  ['sept', 'soixante-dix'],
  ['huit', 'quatre-vingt'],
  ['neuf', 'quatre-vingt-dix'],
];

/** Convertit un entier (< 1 milliard) en lettres françaises — usage OHADA (montant arrêté). */
export function nombreEnLettres(n: number): string {
  const clean = Math.max(0, Math.round(n));
  if (clean === 0) return 'zéro';
  const sousCentaine = (x: number): string => {
    if (x < 20) return UNITS_FR[x][0];
    if (x < 70) {
      const d = Math.floor(x / 10);
      const u = x % 10;
      return u === 0 ? UNITS_FR[d - 1][1] : `${UNITS_FR[d - 1][1]}-${UNITS_FR[u][0]}`;
    }
    if (x < 80) return x === 71 ? 'soixante-et-onze' : `soixante-${sousCentaine(x - 60)}`;
    const u = x % 20;
    return u === 0 ? 'quatre-vingts' : `quatre-vingt-${sousCentaine(u)}`;
  };
  const sousMille = (x: number): string => {
    if (x < 100) return sousCentaine(x);
    const c = Math.floor(x / 100);
    const rest = x % 100;
    const prefix = c === 1 ? 'cent' : `${UNITS_FR[c - 1][0]} cent`;
    return rest === 0 ? prefix : `${prefix} ${sousCentaine(rest)}`;
  };
  const millions = Math.floor(clean / 1000000);
  const milliers = Math.floor((clean % 1000000) / 1000);
  const reste = clean % 1000;
  const parts: string[] = [];
  if (millions > 0) parts.push(millions === 1 ? 'un million' : `${sousMille(millions)} millions`);
  if (milliers > 0) parts.push(milliers === 1 && clean < 2000 ? 'mille' : `${sousMille(milliers)} mille`);
  if (reste > 0) parts.push(sousMille(reste));
  return parts.join(' ');
}

export interface PdfDocumentInput {
  doc: CommercialDocument;
  client?: Client | null;
  clientNomFallback?: string;
  commandeTitre?: string;
  commandeRef?: string;
}

const TYPE_META: Record<string, { titre: string; couleur: [number, number, number] }> = {
  PRO_FORMA: { titre: 'FACTURE PRO FORMA', couleur: RED },
  FACTURE: { titre: 'FACTURE', couleur: NAVY },
  FACTURE_ACOMPTE: { titre: 'FACTURE D\'ACOMPTE', couleur: NAVY },
  RECU: { titre: 'REÇU DE PAIEMENT', couleur: [14, 149, 83] },
  DEVIS: { titre: 'DEVIS', couleur: NAVY },
  BON_COMMANDE: { titre: 'BON DE COMMANDE', couleur: NAVY },
  BON_LIVRAISON: { titre: 'BON DE LIVRAISON', couleur: NAVY },
  CONTRAT: { titre: 'CONTRAT', couleur: NAVY },
  AVOIR: { titre: 'AVOIR', couleur: [122, 16, 150] },
  BON_PARUTION: { titre: 'BON DE PARUTION', couleur: NAVY },
};

/**
 * Génère le PDF d'un document commercial CONCAM (pro forma, facture, reçu…)
 * aux couleurs de la marque, conforme aux mentions OHADA (RCCM, NIF, TVA 18 %).
 */
export function genererDocumentPdf(input: PdfDocumentInput): { blob: Blob; filename: string } {
  const { doc, client } = input;
  const meta = TYPE_META[doc.type] ?? { titre: doc.type.toUpperCase(), couleur: NAVY };
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 15;

  // ─── Bandeau marque ───
  pdf.setFillColor(...NAVY);
  pdf.rect(0, 0, W, 30, 'F');
  pdf.setFillColor(...RED);
  pdf.rect(0, 30, W, 1.6, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text('CONCAM', M, 14);
  pdf.setFontSize(8.5);
  pdf.setFont('helvetica', 'normal');
  pdf.text('AGENCE DE COMMUNICATION 360° — Marketing · Événementiel · Presse', M, 20);
  pdf.text(`${AGENCY_IDENTITY.siege}`, M, 24.5);
  // Type de document à droite
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.setTextColor(...meta.couleur);
  pdf.text(meta.titre, W - M, 14, { align: 'right' });
  pdf.setFontSize(9);
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`N° ${doc.numero}`, W - M, 20.5, { align: 'right' });
  pdf.text(`Date : ${doc.dateEmission}`, W - M, 24.5, { align: 'right' });

  // ─── Blocs client / commande ───
  let y = 42;
  pdf.setTextColor(30, 41, 59);
  pdf.setDrawColor(226, 232, 240);
  pdf.setFillColor(246, 248, 251);
  pdf.roundedRect(M, y, (W - 2 * M) / 2 - 4, 30, 2, 2, 'FD');
  pdf.roundedRect(W / 2 + 2, y, (W - 2 * M) / 2 - 4, 30, 2, 2, 'FD');
  pdf.setFontSize(8);
  pdf.setFont('helvetica', 'bold');
  pdf.text('CLIENT', M + 4, y + 6);
  pdf.text('DOSSIER', W / 2 + 6, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  const clientNom = client?.raisonSociale || doc.clientNom || input.clientNomFallback || 'Client';
  const contact = client?.contacts?.[0];
  pdf.setFont('helvetica', 'bold');
  pdf.text(clientNom.slice(0, 34), M + 4, y + 12);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  const clientLines = [
    client?.secteur || null,
    contact ? `${contact.nom} — ${contact.telephone}` : null,
    client?.adresse || null,
    client?.nif ? `NIF : ${client.nif}` : null,
  ].filter(Boolean) as string[];
  clientLines.slice(0, 3).forEach((l, k) => pdf.text(l.slice(0, 44), M + 4, y + 17 + k * 4.2));
  pdf.setFontSize(9);
  if (input.commandeRef) pdf.text(`Commande : ${input.commandeRef}`, W / 2 + 6, y + 12);
  if (input.commandeTitre) pdf.text(input.commandeTitre.slice(0, 40), W / 2 + 6, y + 17);
  if (doc.jalonAssocie) pdf.text(`Compartiment jalon : ${doc.jalonAssocie}`, W / 2 + 6, y + 22);

  // ─── Lignes ───
  y += 38;
  pdf.setFillColor(...NAVY);
  pdf.rect(M, y, W - 2 * M, 8, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(8.5);
  pdf.setFont('helvetica', 'bold');
  pdf.text('DÉSIGNATION', M + 4, y + 5.5);
  pdf.text('QTÉ', W - M - 62, y + 5.5, { align: 'right' });
  pdf.text('P.U. (GNF)', W - M - 34, y + 5.5, { align: 'right' });
  pdf.text('MONTANT (GNF)', W - M - 4, y + 5.5, { align: 'right' });
  y += 12;
  pdf.setTextColor(30, 41, 59);
  pdf.setFont('helvetica', 'normal');
  for (const ligne of doc.lignes) {
    const pu = ligne.quantite > 0 ? Math.round(ligne.prixUnitaire) : ligne.prixUnitaire;
    pdf.text(ligne.designation.slice(0, 60), M + 4, y);
    pdf.text(String(ligne.quantite), W - M - 62, y, { align: 'right' });
    pdf.text(formatGNF(pu).replace(' GNF', ''), W - M - 34, y, { align: 'right' });
    pdf.text(formatGNF(ligne.quantite * ligne.prixUnitaire).replace(' GNF', ''), W - M - 4, y, { align: 'right' });
    y += 7;
    pdf.setDrawColor(241, 245, 249);
    pdf.line(M, y - 3, W - M, y - 3);
  }

  // ─── Totaux ───
  y += 4;
  const totalHt = doc.montantHT;
  const tva = Math.round(doc.montantTTC - doc.montantHT);
  const rows: [string, string, boolean][] = [
    ['Total HT', formatGNF(totalHt), false],
    [`TVA ${doc.tvaPourcent} %`, formatGNF(tva), false],
    ['NET À PAYER (TTC)', formatGNF(doc.montantTTC), true],
  ];
  for (const [label, val, bold] of rows) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(bold ? 11 : 9.5);
    if (bold) {
      pdf.setFillColor(...RED);
      pdf.rect(W - M - 78, y - 5.5, 78, 10, 'F');
      pdf.setTextColor(255, 255, 255);
    } else {
      pdf.setTextColor(71, 85, 105);
    }
    pdf.text(label, W - M - 74, y);
    pdf.text(val.replace(' GNF', ' GNF'), W - M - 4, y, { align: 'right' });
    y += bold ? 12 : 7;
  }

  // ─── Montant en lettres (OHADA) ───
  pdf.setTextColor(30, 41, 59);
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(8.5);
  const enLettres = `Arrêtée la présente ${meta.titre.toLowerCase()} à la somme de : ${nombreEnLettres(doc.montantTTC)} francs guinéens (${formatGNF(doc.montantTTC)}).`;
  const wrapped = pdf.splitTextToSize(enLettres, W - 2 * M);
  pdf.text(wrapped, M, y + 2);
  y += wrapped.length * 4.5 + 6;

  // ─── Mode de paiement / mentions ───
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  if (doc.type === 'RECU') {
    pdf.text(`Mode de paiement : ${doc.lignes[0]?.designation.split('·')[1]?.trim() || 'Espèces'}`, M, y);
  } else if (doc.type === 'PRO_FORMA') {
    pdf.text('Document pro forma — valable comme proposition commerciale, non constitutif de titre de recette.', M, y);
  } else {
    pdf.text('Paiement à effectuer selon les conditions convenues. Merci de votre confiance.', M, y);
  }

  // ─── Pied de page OHADA ───
  const H = 297;
  pdf.setDrawColor(...NAVY);
  pdf.setLineWidth(0.5);
  pdf.line(M, H - 24, W - M, H - 24);
  pdf.setFontSize(7.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    `${AGENCY_IDENTITY.raisonSociale} · RCCM ${AGENCY_IDENTITY.rccm} · NIF ${AGENCY_IDENTITY.nif} · ${AGENCY_IDENTITY.siege}`,
    M,
    H - 19
  );
  pdf.text(
    `Tél : 00224 622 622 850 / 00224 620 420 827 · agenceconcam2@gmail.com · ${AGENCY_IDENTITY.organeEdite}`,
    M,
    H - 15
  );
  pdf.setFont('helvetica', 'italic');
  pdf.setTextColor(...RED);
  pdf.text(AGENCY_IDENTITY.slogan, M, H - 10.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Document généré par CONCAM Gestion · ${doc.auteur}`, W - M, H - 10.5, { align: 'right' });

  const filename = `${doc.numero}_${doc.type}_${clientNom.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 20)}.pdf`;
  const blob = pdf.output('blob');
  return { blob, filename };
}

/** Télécharge un blob côté navigateur. */
export function telechargerBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Convertit un blob en base64 (pour l'envoi email pièce jointe). */
export function blobEnBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = (reader.result as string).split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Lecture du PDF impossible'));
    reader.readAsDataURL(blob);
  });
}

/** Ouvre WhatsApp (application/web) avec un message pré-rempli pour le destinataire. */
export function ouvrirWhatsApp(telephone: string, message: string): void {
  const digits = telephone.replace(/\D/g, '');
  const intl = digits.startsWith('224') ? digits : `224${digits.replace(/^0+/, '')}`;
  const url = `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank', 'noopener');
}
