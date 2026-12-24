import React, { useState } from 'react';
import { Check, Mail, Send } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { UNITES } from '../config/unites';
import { getUniteOfUser } from '../utils/stateEngine';

export const MessagerieModule: React.FC = () => {
  const { currentUser, messages, users, sendMessage, markMessageRead } = useAppState();
  const maUnite = getUniteOfUser(currentUser);

  const [versUnite, setVersUnite] = useState<string>('agence');
  const [versNom, setVersNom] = useState('');
  const [sujet, setSujet] = useState('');
  const [corps, setCorps] = useState('');
  const [priorite, setPriorite] = useState<'Normale' | 'Haute'>('Normale');

  const boite = messages.filter(
    (m) => m.deNom === currentUser.nom || m.versNom === currentUser.nom || m.versUnite === maUnite || m.versUnite === 'toutes'
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#4895c1]">Messagerie interne · Communication entre compartiments</p>
        <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">Boîte de messagerie</h1>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 lg:col-span-1 h-fit">
          <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><Mail className="w-4 h-4 text-concam-sky" /> Nouveau message</p>
          <div className="space-y-2">
            <select value={versUnite} onChange={(e) => { setVersUnite(e.target.value); setVersNom(''); }} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
              <option value="toutes">📢 Toutes les unités</option>
              {UNITES.map((u) => <option key={u.id} value={u.id}>{u.court}</option>)}
            </select>
            <select value={versNom} onChange={(e) => setVersNom(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
              <option value="">Destinataire nominal (optionnel)</option>
              {users.filter((u) => u.actif).map((u) => <option key={u.id} value={u.nom}>{u.nom} — {u.roleLabel}</option>)}
            </select>
            <input value={sujet} onChange={(e) => setSujet(e.target.value)} placeholder="Sujet" className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <textarea value={corps} onChange={(e) => setCorps(e.target.value)} placeholder="Message…" rows={4} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <div className="flex items-center justify-between gap-2">
              <select value={priorite} onChange={(e) => setPriorite(e.target.value as 'Normale' | 'Haute')} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
                <option>Normale</option>
                <option>Haute</option>
              </select>
              <button
                type="button"
                onClick={() => { if (sujet && corps) { sendMessage({ versUnite: versUnite as never, versNom: versNom || undefined, sujet, corps, priorite }); setSujet(''); setCorps(''); setPriorite('Normale'); } }}
                className="concam-red-gradient text-white rounded-lg px-3.5 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Envoyer
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-3">
          {boite.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-400">
              Aucun message — envoyez le premier message inter-unités depuis le formulaire.
            </div>
          )}
          {boite.map((m) => {
            const lu = m.lusPar.includes(currentUser.nom);
            return (
              <div key={m.id} className={`bg-white border rounded-xl p-4 ${m.priorite === 'Haute' && !lu ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {m.priorite === 'Haute' && <span className="text-rose-600 mr-1">●</span>}
                      {m.sujet}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      De <strong>{m.deNom}</strong> ({m.deUnite}) → {m.versUnite === 'toutes' ? 'toutes les unités' : m.versUnite}{m.versNom ? ` / ${m.versNom}` : ''} · {m.date}
                    </p>
                  </div>
                  {!lu && (
                    <button type="button" onClick={() => markMessageRead(m.id)} className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">
                      <Check className="w-3 h-3" /> Lu
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-700 mt-2 whitespace-pre-wrap">{m.corps}</p>
                {m.lusPar.length > 0 && <p className="text-[10px] text-slate-400 mt-2">Lu par : {m.lusPar.join(', ')}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
