import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bell, Check, Download, Eye, FileText, Mail, MessageCircle, Plus, Printer, Send, Trash2, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { AGENCY_IDENTITY } from '../data/seedData';
import type { CommercialDocument, UniteId } from '../types/concam';
import { checkInvoiceQuoteCoherence, computeHTFromTTC, formatGNF } from '../utils/businessRules';
import { getUniteForPole } from '../config/unites';
import { UniteScopeFilter, UniteBadge, type UniteScope } from './UniteScopeFilter';
import { genererDocumentPdf, telechargerBlob, blobEnBase64, ouvrirWhatsApp } from '../utils/pdfDocuments';

export const DocumentsModule: React.FC = () => {
  const {
    currentUser,
    clients,
    documents,
    orders,
    authToken,
    createCommercialDoc,
    updateDocumentStatus,
    relanceDocument,
    deleteDocument,
    setOpenNewOrderWizard,
    showToast,
  } = useAppState();
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [uniteScope, setUniteScope] = useState<UniteScope>('tous');

  /** Compartiment d'un document : celui de sa commande liée, sinon Agence. */
  const uniteDeDocument = (d: CommercialDocument): UniteId => {
    const o = orders.find((x) => x.id === d.commandeId);
    return o ? getUniteForPole(o.poleId) : 'agence';
  };

  // ── Export PDF / Email / WhatsApp ──
  const genererPdf = (d: CommercialDocument): { base64: string; filename: string } => {
    const order = orders.find((x) => x.id === d.commandeId);
    const client = clients.find((c) => c.id === d.clientId || c.raisonSociale === d.clientNom) || null;
    const { blob, filename } = genererDocumentPdf({ doc: d, client, commandeRef: d.commandeId || undefined, commandeTitre: order?.titre });
    telechargerBlob(blob, filename);
    showToast(`PDF ${d.numero} téléchargé.`);
    return { base64: '', filename };
  };
  const telechargerPdfBase64 = async (d: CommercialDocument): Promise<string> => {
    const order = orders.find((x) => x.id === d.commandeId);
    const client = clients.find((c) => c.id === d.clientId || c.raisonSociale === d.clientNom) || null;
    const { blob, filename } = genererDocumentPdf({ doc: d, client, commandeRef: d.commandeId || undefined, commandeTitre: order?.titre });
    const base64 = await blobEnBase64(blob);
    return JSON.stringify({ base64, filename });
  };
  const [emailDoc, setEmailDoc] = useState<CommercialDocument | null>(null);
  const [emailTo, setEmailTo] = useState('');
  const [emailEnvoi, setEmailEnvoi] = useState(false);
  const ouvrirEmail = async (d: CommercialDocument) => {
    setEmailDoc(d);
    setEmailTo(clients.find((c) => c.id === d.clientId)?.contacts?.[0]?.email || '');
  };
  const envoyerEmail = async () => {
    if (!emailDoc || !emailTo.trim()) return;
    setEmailEnvoi(true);
    try {
      const payload = JSON.parse(await telechargerPdfBase64(emailDoc));
      const res = await fetch('/api/documents/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          documentId: emailDoc.id,
          to: emailTo.trim(),
          subject: `${emailDoc.type} ${emailDoc.numero} — CONCAM SARL`,
          body: `Bonjour,\n\nVeuillez trouver ci-joint le document ${emailDoc.numero} (${emailDoc.type}) concernant votre commande ${emailDoc.commandeId || ''}.\n\nMontant : ${formatGNF(emailDoc.montantTTC)}\n\nCordialement,\nCONCAM SARL — « ${AGENCY_IDENTITY.slogan} »`,
          filename: payload.filename,
          base64: payload.base64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Échec de l\'envoi email.', 'error');
      } else {
        showToast(data.message || 'Email envoyé.', 'success');
        setEmailDoc(null);
      }
    } catch {
      showToast('Erreur réseau pendant l\'envoi email.', 'error');
    } finally {
      setEmailEnvoi(false);
    }
  };
  const envoyerWhatsApp = async (d: CommercialDocument) => {
    // 1. Télécharger le PDF (à joindre manuellement dans WhatsApp)
    const order = orders.find((x) => x.id === d.commandeId);
    const client = clients.find((c) => c.id === d.clientId || c.raisonSociale === d.clientNom) || null;
    const { blob, filename } = genererDocumentPdf({ doc: d, client, commandeRef: d.commandeId || undefined, commandeTitre: order?.titre });
    telechargerBlob(blob, filename);
    // 2. Ouvrir WhatsApp avec le message pré-rempli
    const tel = client?.contacts?.[0]?.telephone || '';
    const message = `Bonjour${client ? ` ${client.raisonSociale}` : ''}, voici votre ${d.type.toLowerCase()} ${d.numero} (${formatGNF(d.montantTTC)}) — commande ${d.commandeId || ''}. Le PDF vient d'être téléchargé, veuillez le joindre au message. — CONCAM SARL`;
    ouvrirWhatsApp(tel, message);
    showToast('PDF téléchargé + WhatsApp ouvert avec le message pré-rempli.', 'success');
  };
  const [previewDoc, setPreviewDoc] = useState<CommercialDocument | null>(null);
  const [createModal, setCreateModal] = useState(false);

  const [docType, setDocType] = useState<CommercialDocument['type']>('FACTURE');
  const [commandeId, setCommandeId] = useState(orders[0]?.id || '');
  const [montantHT, setMontantHT] = useState('1000000');
  const [tvaPourcent, setTvaPourcent] = useState('18');
  const [designation, setDesignation] = useState('');
  const [docFormError, setDocFormError] = useState('');

  useEffect(() => {
    if (orders.length === 0) {
      setCommandeId('');
      return;
    }
    if (!orders.some((o) => o.id === commandeId)) {
      setCommandeId(orders[0].id);
    }
  }, [orders, commandeId]);

  const filteredDocs = useMemo(
    () =>
      documents.filter((d) => {
        const matchType = typeFilter === 'ALL' ? true : d.type === typeFilter;
        const uniteDoc = uniteDeDocument(d);
        const matchUnite = uniteScope === 'tous' || uniteDoc === uniteScope;
        return matchType && matchUnite;
      }),
    [documents, typeFilter, uniteScope]
  );

  const countsUnite = useMemo(() => {
    const c: Partial<Record<UniteScope, number>> = { tous: documents.length };
    for (const d of documents) {
      const u = uniteDeDocument(d);
      c[u] = (c[u] ?? 0) + 1;
    }
    return c;
  }, [documents]);

  const totalFilteredTTC = useMemo(
    () => filteredDocs.reduce((s, d) => s + d.montantTTC, 0),
    [filteredDocs]
  );

  const prefillFromOrder = (targetOrderId: string, nextTva = tvaPourcent) => {
    const order = orders.find((o) => o.id === targetOrderId);
    if (!order) return;
    const net = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
    const tva = Number(nextTva) || 0;
    const ht = computeHTFromTTC(net, tva);
    setMontantHT(String(ht));
    setDesignation(order.titre);
    setDocFormError('');
  };

  const openCreateModal = () => {
    const firstOrderId = commandeId || orders[0]?.id || '';
    setCommandeId(firstOrderId);
    prefillFromOrder(firstOrderId, tvaPourcent);
    setCreateModal(true);
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const order = orders.find((o) => o.id === commandeId);
    const htVal = Number(montantHT) || 0;
    const tvaVal = Number(tvaPourcent) || 0;
    const ttcVal = Math.round(htVal * (1 + tvaVal / 100));

    if (order && (docType === 'FACTURE' || docType === 'FACTURE_ACOMPTE')) {
      const coherence = checkInvoiceQuoteCoherence(
        order.montantDevis,
        order.remisePourcent,
        order.remiseValideeDirectrice,
        ttcVal
      );
      if (!coherence.coherent) {
        if (currentUser.role !== 'directrice') {
          setDocFormError(coherence.message || 'Incohérence documentaire bloquante (Règle DOC-03 / V4).');
          return;
        }
        showToast(`Dérogation Directrice DOC-03 : ${coherence.message}`, 'warning');
      }
    }

    setDocFormError('');
    const created = createCommercialDoc({
      type: docType,
      commandeId,
      montantHT: htVal,
      tvaPourcent: tvaVal,
      designation: designation.trim() || order?.titre || 'Prestation CONCAM SARL',
    });
    setCreateModal(false);
    setDesignation('');
    setPreviewDoc(created);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1995eb]">
            Numérotation séquentielle & mentions OHADA · Archivage automatique Drive
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Registre des documents commerciaux
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 self-start"
        >
          <Plus className="w-4 h-4" />
          Générer un document
        </button>
      </div>

      {/* Type Segmented Filter + Total */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <UniteScopeFilter value={uniteScope} onChange={setUniteScope} counts={countsUnite} />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {[
              { id: 'ALL', label: 'Tous' },
            { id: 'DEVIS', label: 'Devis (DEV-)' },
            { id: 'PRO_FORMA', label: 'Pro forma (PF-)' },
            { id: 'FACTURE', label: 'Factures (FAC-)' },
              { id: 'FACTURE_ACOMPTE', label: 'Acomptes' },
              { id: 'RECU', label: 'Reçus (REC-)' },
              { id: 'BON_COMMANDE', label: 'Bons cmd' },
              { id: 'BON_LIVRAISON', label: 'Livraisons' },
              { id: 'CONTRAT', label: 'Contrats' },
              { id: 'AVOIR', label: 'Avoirs' },
              { id: 'BON_PARUTION', label: 'Parutions' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  typeFilter === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-600 font-mono-num">
            {filteredDocs.length} document(s) · Total TTC :{' '}
            <strong className="text-slate-900">{formatGNF(totalFilteredTTC)}</strong>
          </div>
        </div>
      </div>

      {/* Registry Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Numéro</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Client & Commande</th>
                <th className="py-3 px-3">Émission</th>
                <th className="py-3 px-3">Statut</th>
                <th className="py-3 px-3 text-right">Montant TTC</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                    Aucun document commercial enregistré pour le moment.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono-num font-bold text-[#033a5f] whitespace-nowrap">
                    {d.numero}
                  </td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                    <UniteBadge unite={uniteDeDocument(d)} />
                    <span className="block mt-0.5">{d.type}</span>
                  </td>
                  <td className="py-3 px-3">
                    <p className="font-semibold text-slate-900">{d.clientNom}</p>
                    <p className="font-mono-num text-[11px] text-slate-500">{d.commandeId}</p>
                  </td>
                  <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                    {d.dateEmission}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        d.statut === 'PAYÉ' || d.statut === 'ACCEPTÉ' || d.statut === 'ARCHIVÉ'
                          ? 'text-emerald-700'
                          : d.statut === 'IMPAYÉ'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {d.statut}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                    {formatGNF(d.montantTTC)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(d)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#033a5f] font-medium hover:bg-slate-100"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Aperçu PDF
                    </button>
                    {(d.statut === 'BROUILLON' || d.statut === 'VALIDÉ') && (
                      <button
                        type="button"
                        onClick={() => updateDocumentStatus(d.id, 'ENVOYÉ')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Envoyer
                      </button>
                    )}
                    {d.type === 'DEVIS' && d.statut === 'ENVOYÉ' && (
                      <button
                        type="button"
                        onClick={() => updateDocumentStatus(d.id, 'ACCEPTÉ')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Marquer accepté
                      </button>
                    )}
                    {(d.type === 'FACTURE' || d.type === 'FACTURE_ACOMPTE') &&
                      (d.statut === 'ENVOYÉ' || d.statut === 'IMPAYÉ') && (
                        <button
                          type="button"
                          onClick={() => relanceDocument(d.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        >
                          <Bell className="w-3.5 h-3.5" />
                          Relancer ({d.relancesEnvoyees})
                        </button>
                      )}
                    {/* Télécharger PDF / Email / WhatsApp (exigence Direction) */}
                    <button
                      type="button"
                      title="Télécharger en PDF"
                      aria-label={`Télécharger ${d.numero} en PDF`}
                      onClick={() => genererPdf(d)}
                      className="inline-flex items-center px-2 py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:border-concam-navy hover:text-concam-navy transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Envoyer par email (SMTP)"
                      aria-label={`Envoyer ${d.numero} par email`}
                      onClick={() => ouvrirEmail(d)}
                      className="inline-flex items-center px-2 py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:border-concam-royal hover:text-concam-royal transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Envoyer par WhatsApp (télécharge le PDF et ouvre WhatsApp)"
                      aria-label={`Envoyer ${d.numero} par WhatsApp`}
                      onClick={() => envoyerWhatsApp(d)}
                      className="inline-flex items-center px-2 py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:border-concam-green hover:text-concam-green transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </button>
                    {['directrice', 'administrateur', 'assistante', 'comptabilite'].includes(currentUser.role) && (
                      <button
                        type="button"
                        title="Mettre à la corbeille (30 jours)"
                        aria-label={`Mettre ${d.numero} à la corbeille`}
                        onClick={() => {
                          if (window.confirm(`Mettre le document ${d.numero} à la corbeille (restauration possible pendant 30 jours) ?`)) {
                            deleteDocument(d.id);
                          }
                        }}
                        className="inline-flex items-center px-2 py-1.5 rounded-lg border border-slate-200 text-slate-400 hover:border-concam-red hover:text-concam-red hover:bg-concam-red-soft transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Aperçu Document OHADA (6.3) */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <FileText className="w-4 h-4 text-[#033a5f]" />
                <span>Aperçu PDF conforme OHADA · {previewDoc.numero}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimer / PDF
                </button>
                <button type="button" onClick={() => setPreviewDoc(null)} className="p-1 text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 text-xs">
              <div className="flex justify-between items-start border-b border-slate-200 pb-5">
                <div>
                  <h2 className="font-display font-bold text-xl text-[#033a5f]">
                    {AGENCY_IDENTITY.raisonSociale}
                  </h2>
                  <p className="text-slate-600 mt-0.5">{AGENCY_IDENTITY.positionnement}</p>
                  <p className="text-slate-500 mt-1">{AGENCY_IDENTITY.siege}</p>
                  <p className="font-mono-num text-[11px] text-slate-500 mt-1">
                    RCCM : {AGENCY_IDENTITY.rccm} · NIF : {AGENCY_IDENTITY.nif}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">{previewDoc.type}</p>
                  <p className="font-mono-num text-base font-bold text-[#033a5f] mt-0.5">
                    {previewDoc.numero}
                  </p>
                  <p className="text-slate-500 mt-1">Date : {previewDoc.dateEmission}</p>
                  <p className="text-slate-500">Réf. commande : {previewDoc.commandeId}</p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <p className="text-[11px] text-slate-500">Facturé à / Destinataire :</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{previewDoc.clientNom}</p>
              </div>

              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-[11px] text-slate-500">
                    <th className="py-2 text-left">Désignation</th>
                    <th className="py-2 text-right">Qté</th>
                    <th className="py-2 text-right">P.U. HT</th>
                    <th className="py-2 text-right">Total HT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewDoc.lignes.map((l, i) => (
                    <tr key={i}>
                      <td className="py-2.5 text-slate-800">{l.designation}</td>
                      <td className="py-2.5 text-right font-mono-num">{l.quantite}</td>
                      <td className="py-2.5 text-right font-mono-num">{formatGNF(l.prixUnitaire)}</td>
                      <td className="py-2.5 text-right font-mono-num font-semibold">
                        {formatGNF(l.quantite * l.prixUnitaire)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-64 space-y-1.5 border-t border-slate-200 pt-3">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total HT :</span>
                    <span className="font-mono-num font-semibold">{formatGNF(previewDoc.montantHT)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">TVA ({previewDoc.tvaPourcent} %) :</span>
                    <span className="font-mono-num">
                      {formatGNF(previewDoc.montantTTC - previewDoc.montantHT)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#033a5f] border-t border-slate-200 pt-2">
                    <span>Net à payer (TTC) :</span>
                    <span className="font-mono-num">{formatGNF(previewDoc.montantTTC)}</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 text-[11px] text-slate-500 flex justify-between">
                <span>Archivé dans Drive : {previewDoc.drivePath}</span>
                <span>{AGENCY_IDENTITY.slogan}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Génération Document */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Générer un document commercial</h3>
              <button type="button" onClick={() => setCreateModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            {orders.length === 0 ? (
              <div className="space-y-3 text-xs">
                <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  Aucune commande active. Créez d'abord une commande pour y rattacher un devis ou une facture.
                </p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setCreateModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateModal(false);
                      setOpenNewOrderWizard(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
                  >
                    Créer une commande
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleGenerate} className="space-y-3 text-xs">
                {docFormError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2 font-medium"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{docFormError}</span>
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Type de document</label>
                  <select
                    value={docType}
                    onChange={(e) => {
                      setDocType(e.target.value as CommercialDocument['type']);
                      setDocFormError('');
                    }}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option value="DEVIS">Devis (DEV-2026-...)</option>
                    <option value="FACTURE">Facture (FAC-2026-...)</option>
                    <option value="FACTURE_ACOMPTE">Facture d'acompte (FAC-2026-...)</option>
                    <option value="BON_COMMANDE">Bon de commande (BC-2026-...)</option>
                    <option value="BON_LIVRAISON">Bon de livraison (BL-2026-...)</option>
                    <option value="CONTRAT">Contrat (CTR-2026-...)</option>
                    <option value="AVOIR">Avoir (AVR-2026-...)</option>
                    <option value="BON_PARUTION">Bon de parution (BP-2026-...)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Commande associée</label>
                  <select
                    value={commandeId}
                    onChange={(e) => {
                      setCommandeId(e.target.value);
                      prefillFromOrder(e.target.value, tvaPourcent);
                    }}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} — {o.clientNom} ({o.titre})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Montant HT (GNF)</label>
                    <input
                      type="number"
                      value={montantHT}
                      onChange={(e) => {
                        setMontantHT(e.target.value);
                        setDocFormError('');
                      }}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">TVA (%)</label>
                    <input
                      type="number"
                      value={tvaPourcent}
                      onChange={(e) => {
                        setTvaPourcent(e.target.value);
                        setDocFormError('');
                      }}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Désignation principale</label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Laisser vide pour reprendre le titre de la commande"
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setCreateModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                    Annuler
                  </button>
                  <button type="submit" className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold">
                    Générer & archiver PDF
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ═══ Modal envoi email (SMTP) ═══ */}
      {emailDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900 inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-concam-royal" /> Envoyer {emailDoc.numero} par email
              </h3>
              <button type="button" onClick={() => setEmailDoc(null)} aria-label="Fermer" className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="bg-slate-50 rounded-lg px-3 py-2 text-xs text-slate-600">
              {emailDoc.type} · Montant TTC : <strong className="font-mono-num">{formatGNF(emailDoc.montantTTC)}</strong><br />
              Pièce jointe PDF générée automatiquement et attachée à l'email.
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Destinataire *</label>
              <input
                type="email"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="client@entreprise.gn"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-concam-sky"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEmailDoc(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600">Annuler</button>
              <button
                type="button"
                disabled={emailEnvoi || !emailTo.trim()}
                onClick={envoyerEmail}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white text-xs font-semibold hover:brightness-110 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> {emailEnvoi ? 'Envoi en cours…' : 'Envoyer par email'}
              </button>
            </div>
            <p className="text-[10px] text-slate-400">Envoi via le serveur SMTP configuré dans Paramétrage → Messagerie.</p>
          </div>
        </div>
      )}
    </div>
  );
};
