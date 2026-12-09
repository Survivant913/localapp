import { useState } from 'react';
import { X, Copy, Send, Check } from 'lucide-react';

const TEMPLATES = [
    {
        id: 'intro',
        label: 'Premier contact — Rachat de lot',
        subject: (name) => `Rachat de matériel de chantier réformé / dormant — ${name}`,
        body: (name) =>
            `Bonjour,\n\nJe me permets de contacter ${name} concernant le rachat en lot de matériel de chantier réformé ou dormant (étais, échafaudages, banches, grues, poids lourds).\n\nNous achetons comptant avant enlèvement et assurons le chargement avec nos propres camions directement sur votre dépôt.\n\nAuriez-vous du matériel prévu à la réforme ou disponible prochainement ?\n\nCordialement,`,
    },
    {
        id: 'followup',
        label: 'Relance après appel',
        subject: (name) => `Suite à notre échange téléphonique — ${name}`,
        body: (name) =>
            `Bonjour,\n\nComme convenu lors de notre échange téléphonique avec ${name}, je vous laisse mes coordonnées.\n\nN'hésitez pas à m'envoyer quelques photos ou une liste approximative dès que vous faites le tri sur votre dépôt.\n\nCordialement,`,
    },
    {
        id: 'visit',
        label: 'Demande de visite dépôt',
        subject: (name) => `Estimation sur place de votre matériel — ${name}`,
        body: (name) =>
            `Bonjour,\n\nJe suis dans votre secteur cette semaine et peux passer 15 minutes sur le dépôt de ${name} pour chiffrer vos lots disponibles sans engagement.\n\nQuel créneau vous conviendrait le mieux ?\n\nCordialement,`,
    },
];

export default function EmailTemplateModal({ company, onMarkSent, onClose }) {
    const [tplId, setTplId] = useState('intro');
    const [subject, setSubject] = useState(() => TEMPLATES[0].subject(company.name));
    const [body, setBody] = useState(() => TEMPLATES[0].body(company.name));
    const [copied, setCopied] = useState(false);

    const switchTemplate = (id) => {
        setTplId(id);
        const t = TEMPLATES.find(x => x.id === id) || TEMPLATES[0];
        setSubject(t.subject(company.name));
        setBody(t.body(company.name));
    };

    const handleCopy = () => {
        navigator.clipboard?.writeText(`Objet : ${subject}\n\n${body}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    const handleMailto = () => {
        const mailto = `mailto:${encodeURIComponent(company.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        window.open(mailto, '_blank');
        onMarkSent(company.id);
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
            <div className="w-full max-w-lg bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4 shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <h3 className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white">Email — {company.name}</h3>
                    <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                    {TEMPLATES.map(t => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => switchTemplate(t.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border ${
                                tplId === t.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white font-bold' : 'bg-zinc-50 dark:bg-[#09090b] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="space-y-2 text-xs">
                    <input
                        type="text"
                        value={subject}
                        onChange={e => setSubject(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-semibold outline-none"
                    />
                    <textarea
                        value={body}
                        onChange={e => setBody(e.target.value)}
                        rows={7}
                        className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none resize-none"
                    />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs">
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-mono flex items-center gap-1.5"
                    >
                        {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                        {copied ? 'Copié' : 'Copier'}
                    </button>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onMarkSent(company.id)}
                            className="px-3 py-1.5 rounded-lg border border-sky-500/40 text-sky-600 dark:text-sky-400 font-mono font-bold"
                        >
                            Marquer "Mail envoyé"
                        </button>
                        <button
                            type="button"
                            onClick={handleMailto}
                            className="px-3.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold flex items-center gap-1.5"
                        >
                            <Send size={12} /> Ouvrir Mail
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
