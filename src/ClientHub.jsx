import { useState, useEffect, useMemo, useRef } from 'react';
import {
    Users, FileText, ShoppingBag, Plus, Search,
    X, Printer, Save, Trash2, Wallet, ArrowRightLeft,
    Clock, Pencil, MapPin, Mail, Phone, Package,
    ZoomIn, ZoomOut, Copy, CopyPlus, Check, AlertCircle,
    CheckCircle2, ChevronDown, ArrowUpRight
} from 'lucide-react';

const STATUS_LABELS = {
    Draft: 'Brouillon',
    Sent: 'Envoyé',
    Paid: 'Payée',
    Accepted: 'Accepté',
    Invoiced: 'Facturé',
    Rejected: 'Refusé',
};

const STATUS_BADGE_CLASSES = {
    Draft: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700',
    Sent: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30',
    Paid: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    Accepted: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30',
    Invoiced: 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-[#09090b] dark:border-white',
    Rejected: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
};

const toLocalISO = (d = new Date()) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const addDaysLocalISO = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toLocalISO(d);
};

const normalizeDateInput = (val) => {
    if (!val) return '';
    return String(val).slice(0, 10);
};

const formatCurrency = (val) =>
    new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(val) || 0);

const formatDateFR = (d) => {
    if (!d) return '—';
    const raw = normalizeDateInput(d);
    const parsed = new Date(`${raw}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleDateString('fr-FR');
};

const getOverdueDays = (dueDateStr) => {
    const raw = normalizeDateInput(dueDateStr);
    if (!raw) return null;
    const due = new Date(`${raw}T00:00:00`);
    if (Number.isNaN(due.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((today - due) / 86400000);
};

const getInitials = (name) => (name ? name.trim().substring(0, 2).toUpperCase() : '??');

const inferTaxRate = (doc) => {
    if (typeof doc?.taxRate === 'number' && !Number.isNaN(doc.taxRate)) return doc.taxRate;
    const items = Array.isArray(doc?.items) ? doc.items : [];
    const sub = items.reduce((sum, it) => sum + Number(it?.qty || 0) * Number(it?.price || 0), 0);
    if (sub > 0 && typeof doc?.total === 'number' && !Number.isNaN(doc.total)) {
        const ratio = ((doc.total / sub) - 1) * 100;
        if (Math.abs(ratio) < 0.05) return 0;
        return Math.max(0, Math.round(ratio * 10) / 10);
    }
    if ((doc?.notes || '').includes('293 B')) return 0;
    return 20;
};

const generateDocNumber = (type, existingDocs) => {
    const prefix = type === 'quote' ? 'DEV' : 'FACT';
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const used = new Set((existingDocs || []).map(d => String(d.number || '').trim()));

    let counter = 1;
    while (counter < 10000) {
        const candidate = `${prefix}-${year}${month}-${String(counter).padStart(3, '0')}`;
        if (!used.has(candidate)) return candidate;
        counter += 1;
    }
    return `${prefix}-${year}${month}-${Date.now()}`;
};

const mapClientForDB = (c, userId) => ({
    id: c.id,
    user_id: c.user_id || userId,
    name: c.name,
    contact_person: c.contact_person || '',
    email: c.email || '',
    phone: c.phone || '',
    address: c.address || '',
    status: c.status || 'Active',
});

const mapQuoteForDB = (q, userId) => ({
    id: q.id,
    user_id: q.user_id || userId,
    number: q.number,
    client_id: q.client_id || null,
    client_name: q.client_name || '',
    client_address: q.client_address || '',
    date: q.date,
    due_date: q.dueDate || q.due_date || null,
    items: q.items || [],
    total: Number(q.total || 0),
    status: q.status || 'Draft',
    notes: q.notes || '',
});

const mapInvoiceForDB = (inv, userId) => ({
    id: inv.id,
    user_id: inv.user_id || userId,
    number: inv.number,
    client_id: inv.client_id || null,
    client_name: inv.client_name || '',
    client_address: inv.client_address || '',
    date: inv.date,
    due_date: inv.dueDate || inv.due_date || null,
    items: inv.items || [],
    total: Number(inv.total || 0),
    status: inv.status || 'Draft',
    target_account_id: inv.target_account_id || null,
    notes: inv.notes || '',
});

const mapCatalogForDB = (item, userId) => ({
    id: item.id,
    user_id: item.user_id || userId,
    name: item.name,
    price: Number(item.price || 0),
});

// =========================================================================
// ÉDITEUR DE DOCUMENT A4 (DEVIS / FACTURE)
// =========================================================================
function DocumentEditor({
    type,
    initialDoc,
    prefillClient,
    onClose,
    clients,
    catalog,
    accounts,
    profile,
    existingDocs,
    onSave,
}) {
    const isInvoice = type === 'invoice';
    const companyDisplayName = profile?.company_name || profile?.companyName || profile?.name || 'Votre Entreprise';

    const buildInitialState = () => {
        if (initialDoc) {
            return {
                ...initialDoc,
                date: normalizeDateInput(initialDoc.date) || toLocalISO(),
                dueDate: normalizeDateInput(initialDoc.dueDate || initialDoc.due_date) || addDaysLocalISO(30),
                client_id: initialDoc.client_id || '',
                client_name: initialDoc.client_name || '',
                client_address: initialDoc.client_address || '',
                items: Array.isArray(initialDoc.items) && initialDoc.items.length > 0
                    ? initialDoc.items.map(it => ({ desc: it.desc || '', qty: Number(it.qty ?? 1), price: Number(it.price ?? 0) }))
                    : [{ desc: 'Prestation', qty: 1, price: 0 }],
                status: initialDoc.status || 'Draft',
                target_account_id: initialDoc.target_account_id || accounts[0]?.id || '',
                notes: initialDoc.notes ?? (isInvoice ? 'Paiement à réception.' : 'Acompte de 30% à la signature.'),
                taxRate: inferTaxRate(initialDoc),
            };
        }

        const c = prefillClient || null;
        return {
            id: Date.now(),
            number: generateDocNumber(type, existingDocs),
            date: toLocalISO(),
            dueDate: addDaysLocalISO(30),
            client_id: c ? c.id : '',
            client_name: c ? c.name : '',
            client_address: c ? [c.address, c.email, c.phone].filter(Boolean).join('\n') : '',
            items: [{ desc: 'Prestation', qty: 1, price: 0 }],
            status: 'Draft',
            target_account_id: accounts[0]?.id || '',
            notes: isInvoice ? 'Paiement à réception.' : 'Validité du devis : 30 jours.\nAcompte de 30% à la signature.',
            taxRate: 20,
        };
    };

    const [doc, setDoc] = useState(buildInitialState);
    const [zoom, setZoom] = useState(0.68);
    const [mobilePane, setMobilePane] = useState('edit'); // 'edit' | 'preview'
    const [errorMsg, setErrorMsg] = useState('');
    const [clientMenuOpen, setClientMenuOpen] = useState(false);
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const [catalogMenuIdx, setCatalogMenuIdx] = useState(null);

    const clientMenuRef = useRef(null);
    const accountMenuRef = useRef(null);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') {
                if (clientMenuOpen) setClientMenuOpen(false);
                else if (accountMenuOpen) setAccountMenuOpen(false);
                else if (catalogMenuIdx !== null) setCatalogMenuIdx(null);
                else onClose();
            }
        };
        const onDocClick = (e) => {
            if (clientMenuRef.current && !clientMenuRef.current.contains(e.target)) setClientMenuOpen(false);
            if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) setAccountMenuOpen(false);
        };
        window.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', onDocClick);
        return () => {
            window.removeEventListener('keydown', onKey);
            document.removeEventListener('mousedown', onDocClick);
        };
    }, [clientMenuOpen, accountMenuOpen, catalogMenuIdx, onClose]);

    const subTotal = doc.items.reduce((acc, i) => acc + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
    const taxRateNum = Math.max(0, Number(doc.taxRate) || 0);
    const taxAmount = subTotal * (taxRateNum / 100);
    const total = subTotal + taxAmount;

    const selectClient = (c) => {
        setDoc(prev => ({
            ...prev,
            client_id: c.id,
            client_name: c.name,
            client_address: [c.address, c.email, c.phone].filter(Boolean).join('\n'),
        }));
        setClientMenuOpen(false);
        setErrorMsg('');
    };

    const toggleAutoEntrepreneur = () => {
        const mention = 'TVA non applicable, art. 293 B du CGI.';
        setDoc(prev => {
            const notesStr = prev.notes || '';
            const isAE = Number(prev.taxRate) === 0 && notesStr.includes('293 B');
            if (isAE) {
                return {
                    ...prev,
                    taxRate: 20,
                    notes: notesStr.replace(mention, '').replace(/\n{3,}/g, '\n\n').trim(),
                };
            }
            return {
                ...prev,
                taxRate: 0,
                notes: notesStr.includes('293 B') ? notesStr : (notesStr ? `${notesStr}\n\n${mention}` : mention),
            };
        });
    };

    const addItem = () => {
        setDoc(prev => ({ ...prev, items: [...prev.items, { desc: '', qty: 1, price: 0 }] }));
    };

    const updateItemField = (index, field, value) => {
        setDoc(prev => ({
            ...prev,
            items: prev.items.map((it, idx) => (idx === index ? { ...it, [field]: value } : it)),
        }));
    };

    const applyCatalogItem = (index, catItem) => {
        setDoc(prev => ({
            ...prev,
            items: prev.items.map((it, idx) => (idx === index ? { ...it, desc: catItem.name, price: Number(catItem.price || 0) } : it)),
        }));
        setCatalogMenuIdx(null);
    };

    const removeItem = (index) => {
        setDoc(prev => {
            if (prev.items.length <= 1) return prev;
            return { ...prev, items: prev.items.filter((_, idx) => idx !== index) };
        });
    };

    const handleSave = () => {
        if (!doc.number?.trim()) {
            setErrorMsg('Numéro de document requis.');
            return;
        }
        if (!doc.client_id && !doc.client_name?.trim()) {
            setErrorMsg('Veuillez sélectionner ou renseigner un client.');
            return;
        }
        const cleanItems = doc.items.map(it => ({
            desc: (it.desc || '').trim() || 'Prestation',
            qty: Number(it.qty) || 0,
            price: Number(it.price) || 0,
        }));
        const finalDoc = {
            ...doc,
            number: doc.number.trim(),
            items: cleanItems,
            subTotal,
            taxRate: taxRateNum,
            total,
        };
        onSave(finalDoc, Boolean(initialDoc));
    };

    const handlePrint = () => {
        const content = document.getElementById('invoice-paper');
        if (!content) return;
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            setErrorMsg('Autorisez les fenêtres pop-up pour imprimer le PDF.');
            return;
        }

        printWindow.document.write(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>${doc.number}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .print-container { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; padding: 40px 44px; display: flex; flex-direction: column; justify-content: space-between; }
  .print-content { flex: 1; }
  .flex { display: flex; }
  .flex-col { flex-direction: column; }
  .justify-between { justify-content: space-between; }
  .justify-end { justify-content: flex-end; }
  .items-start { align-items: flex-start; }
  .items-end { align-items: flex-end; }
  .grid { display: grid; }
  .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gap-12 { gap: 48px; }
  .w-full { width: 100%; }
  .w-1\\/3, .doc-box { width: 36%; }
  .mb-1 { margin-bottom: 4px; }
  .mb-2 { margin-bottom: 8px; }
  .mb-3 { margin-bottom: 12px; }
  .mb-12 { margin-bottom: 40px; }
  .mb-16 { margin-bottom: 52px; }
  .mt-1 { margin-top: 4px; }
  .mt-8 { margin-top: 28px; }
  .pt-4 { padding-top: 14px; }
  .pt-8 { padding-top: 24px; }
  .py-3 { padding-top: 10px; padding-bottom: 10px; }
  .py-4 { padding-top: 12px; padding-bottom: 12px; }
  .pl-4 { padding-left: 16px; }
  .text-left { text-align: left; }
  .text-right { text-align: right; }
  .text-center { text-align: center; }
  .uppercase { text-transform: uppercase; }
  .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .font-bold { font-weight: 700; }
  .font-medium { font-weight: 500; }
  .font-light { font-weight: 300; }
  .italic { font-style: italic; }
  .whitespace-pre-line { white-space: pre-line; }
  .whitespace-pre-wrap { white-space: pre-wrap; }
  .leading-tight { line-height: 1.25; }
  .leading-relaxed { line-height: 1.6; }
  .tracking-wide { letter-spacing: 0.04em; }
  .tracking-widest { letter-spacing: 0.1em; }
  .text-4xl { font-size: 32px; }
  .text-3xl { font-size: 26px; }
  .text-xl { font-size: 18px; }
  .text-lg { font-size: 16px; }
  .text-sm { font-size: 13px; }
  .text-xs { font-size: 11px; }
  .text-\\[11px\\] { font-size: 11px; }
  .text-\\[10px\\] { font-size: 10px; }
  .border-l-4 { border-left: 4px solid #0f172a; }
  .border-b { border-bottom: 1px solid #e2e8f0; }
  .border-t { border-top: 1px solid #e2e8f0; }
  .border-slate-900 { border-color: #0f172a; }
  .text-slate-900 { color: #0f172a; }
  .text-slate-800 { color: #1e293b; }
  .text-slate-700 { color: #334155; }
  .text-slate-600 { color: #475569; }
  .text-slate-500 { color: #64748b; }
  .text-slate-400 { color: #94a3b8; }
  .text-slate-300 { color: #94a3b8; }
  .space-y-1 > * + * { margin-top: 4px; }
  .space-y-3 > * + * { margin-top: 10px; }
  table { border-collapse: collapse; width: 100%; }
  img { max-height: 64px; width: auto; object-fit: contain; }
  .invoice-footer { border-top: 1px solid #e2e8f0; padding-top: 22px; }
</style>
</head>
<body>
<div class="print-container">${content.innerHTML}</div>
<script>
window.onload = function() {
  setTimeout(function() { window.print(); window.close(); }, 250);
};
</script>
</body>
</html>`);
        printWindow.document.close();
    };

    const selectedAccount = accounts.find(a => String(a.id) === String(doc.target_account_id));
    const selectedClient = clients.find(c => String(c.id) === String(doc.client_id));
    const isAE = taxRateNum === 0 && (doc.notes || '').includes('293 B');
    const legalParts = [
        profile?.siret ? `SIRET ${profile.siret}` : '',
        taxRateNum > 0 && profile?.tva_number ? `TVA ${profile.tva_number}` : '',
    ].filter(Boolean);

    return (
        <div className="fixed inset-0 bg-black/80 z-[100] flex flex-col overflow-hidden backdrop-blur-sm">
            {/* BARRE SUPÉRIEURE */}
            <div className="bg-[#111113] px-4 md:px-6 py-3.5 border-b border-zinc-800 flex flex-wrap justify-between items-center gap-3 text-white">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-[#09090b] border border-zinc-800">
                        {isInvoice ? <FileText size={17} /> : <ShoppingBag size={17} />}
                    </div>
                    <div>
                        <h2 className="text-sm font-mono font-bold uppercase tracking-wider">
                            {initialDoc ? 'Modifier' : 'Nouveau'} {isInvoice ? 'Facture' : 'Devis'} · {doc.number}
                        </h2>
                        {errorMsg && (
                            <p className="text-[11px] font-mono text-rose-400 flex items-center gap-1 mt-0.5">
                                <AlertCircle size={12} /> {errorMsg}
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex lg:hidden bg-[#09090b] border border-zinc-800 rounded-lg p-0.5 text-[11px] font-mono">
                        <button
                            type="button"
                            onClick={() => setMobilePane('edit')}
                            className={`px-2.5 py-1 rounded ${mobilePane === 'edit' ? 'bg-white text-[#09090b] font-bold' : 'text-zinc-400'}`}
                        >
                            Édition
                        </button>
                        <button
                            type="button"
                            onClick={() => setMobilePane('preview')}
                            className={`px-2.5 py-1 rounded ${mobilePane === 'preview' ? 'bg-white text-[#09090b] font-bold' : 'text-zinc-400'}`}
                        >
                            Aperçu A4
                        </button>
                    </div>

                    <div className="hidden lg:flex items-center gap-1.5 bg-[#09090b] rounded-lg px-2 py-1 border border-zinc-800">
                        <button type="button" onClick={() => setZoom(z => Math.max(0.45, Number((z - 0.1).toFixed(2))))} className="p-1 text-zinc-400 hover:text-white">
                            <ZoomOut size={14} />
                        </button>
                        <span className="text-[11px] font-mono w-10 text-center text-zinc-300">{Math.round(zoom * 100)}%</span>
                        <button type="button" onClick={() => setZoom(z => Math.min(1.25, Number((z + 0.1).toFixed(2))))} className="p-1 text-zinc-400 hover:text-white">
                            <ZoomIn size={14} />
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={handlePrint}
                        className="px-3.5 py-2 rounded-lg border border-zinc-700 bg-[#09090b] text-zinc-200 hover:border-zinc-500 text-xs font-mono font-bold flex items-center gap-1.5"
                    >
                        <Printer size={14} /> <span className="hidden sm:inline">PDF / Imprimer</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="px-4 py-2 rounded-lg bg-white text-[#09090b] hover:opacity-90 text-xs font-mono font-bold uppercase flex items-center gap-1.5"
                    >
                        <Save size={14} /> Enregistrer
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-lg border border-zinc-800 text-zinc-400 hover:text-white"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            {/* CORPS ÉDITEUR + FEUILLE A4 */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                {/* PANNEAU GAUCHE : FORMULAIRE */}
                <div className={`${mobilePane === 'edit' ? 'block' : 'hidden'} lg:block w-full lg:w-[440px] xl:w-[480px] shrink-0 bg-zinc-50 dark:bg-[#111113] border-r border-zinc-200 dark:border-zinc-800 overflow-y-auto custom-scrollbar p-5 space-y-5`}>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">Numéro</label>
                            <input
                                type="text"
                                value={doc.number}
                                onChange={(e) => setDoc(prev => ({ ...prev, number: e.target.value }))}
                                className="w-full px-3 py-2 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono font-bold text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">Statut</label>
                            <div className="flex gap-1 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[10px] font-mono">
                                {['Draft', 'Sent', ...(isInvoice ? ['Paid'] : ['Accepted'])].map(st => (
                                    <button
                                        key={st}
                                        type="button"
                                        onClick={() => setDoc(prev => ({ ...prev, status: st }))}
                                        className={`flex-1 py-1 rounded font-bold truncate ${doc.status === st ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500'}`}
                                    >
                                        {STATUS_LABELS[st]}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Client Selector custom */}
                    <div ref={clientMenuRef} className="relative space-y-2">
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">Client destinataire</label>
                        <button
                            type="button"
                            onClick={() => setClientMenuOpen(p => !p)}
                            className="w-full px-3 py-2.5 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-medium text-zinc-900 dark:text-white flex items-center justify-between hover:border-zinc-400"
                        >
                            <span className="truncate">{selectedClient ? selectedClient.name : (doc.client_name || 'Sélectionner un client...')}</span>
                            <ChevronDown size={14} className="text-zinc-400 shrink-0" />
                        </button>
                        {clientMenuOpen && (
                            <div className="absolute left-0 right-0 top-16 z-30 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-2xl max-h-56 overflow-y-auto custom-scrollbar p-1 text-xs">
                                {clients.length === 0 ? (
                                    <p className="p-3 text-center text-zinc-500 font-mono">Aucun client enregistré.</p>
                                ) : (
                                    clients.map(c => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => selectClient(c)}
                                            className={`w-full text-left px-3 py-2 rounded flex items-center justify-between ${String(doc.client_id) === String(c.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                        >
                                            <span className="truncate">{c.name}</span>
                                            {c.email && <span className="text-[10px] font-mono opacity-60 truncate ml-2">{c.email}</span>}
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                        <textarea
                            rows={2}
                            value={doc.client_address}
                            onChange={(e) => setDoc(prev => ({ ...prev, client_address: e.target.value }))}
                            placeholder="Adresse / coordonnées affichées sur le document..."
                            className="w-full px-3 py-2 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 outline-none focus:border-zinc-500 resize-none"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">Date d&apos;émission</label>
                            <input
                                type="date"
                                value={doc.date}
                                onChange={(e) => setDoc(prev => ({ ...prev, date: e.target.value }))}
                                className="w-full px-3 py-2 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">{isInvoice ? 'Échéance' : 'Validité'}</label>
                            <input
                                type="date"
                                value={doc.dueDate}
                                onChange={(e) => setDoc(prev => ({ ...prev, dueDate: e.target.value }))}
                                className="w-full px-3 py-2 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                            />
                        </div>
                    </div>

                    {isInvoice && (
                        <div ref={accountMenuRef} className="relative bg-white dark:bg-[#09090b] p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                            <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5 flex items-center gap-1.5">
                                <Wallet size={12} /> Compte bancaire d&apos;encaissement
                            </label>
                            <button
                                type="button"
                                onClick={() => setAccountMenuOpen(p => !p)}
                                className="w-full px-3 py-2 bg-zinc-50 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-white flex items-center justify-between"
                            >
                                <span>{selectedAccount ? selectedAccount.name : 'Choisir un compte Budget...'}</span>
                                <ChevronDown size={13} className="text-zinc-400" />
                            </button>
                            {accountMenuOpen && (
                                <div className="absolute left-3.5 right-3.5 mt-1 z-30 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1 text-xs">
                                    {accounts.length === 0 ? (
                                        <p className="p-2 text-zinc-500 font-mono">Aucun compte créé dans Budget.</p>
                                    ) : (
                                        accounts.map(acc => (
                                            <button
                                                key={acc.id}
                                                type="button"
                                                onClick={() => {
                                                    setDoc(prev => ({ ...prev, target_account_id: acc.id }));
                                                    setAccountMenuOpen(false);
                                                }}
                                                className={`w-full text-left px-3 py-1.5 rounded ${String(doc.target_account_id) === String(acc.id) ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] font-bold' : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                            >
                                                {acc.name}
                                            </button>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Fiscalité */}
                    <div className="bg-white dark:bg-[#09090b] p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">Régime TVA</span>
                            <button
                                type="button"
                                onClick={toggleAutoEntrepreneur}
                                className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold border transition-colors ${isAE ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-800'}`}
                            >
                                {isAE ? 'Art. 293 B actif (0%)' : 'Mode AE (TVA 0%)'}
                            </button>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
                            {[0, 5.5, 10, 20].map(rate => (
                                <button
                                    key={rate}
                                    type="button"
                                    onClick={() => setDoc(prev => ({ ...prev, taxRate: rate }))}
                                    className={`py-1.5 rounded border font-bold ${taxRateNum === rate ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] border-zinc-900 dark:border-white' : 'bg-zinc-50 dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-500'}`}
                                >
                                    {rate}%
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Lignes de prestation */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                                Lignes ({doc.items.length})
                            </label>
                            <span className="text-xs font-mono font-bold text-zinc-900 dark:text-white">
                                Total TTC : {formatCurrency(total)}
                            </span>
                        </div>

                        <div className="space-y-2">
                            {doc.items.map((item, idx) => (
                                <div key={idx} className="bg-white dark:bg-[#09090b] p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={item.desc}
                                            onChange={(e) => updateItemField(idx, 'desc', e.target.value)}
                                            placeholder="Description de la prestation..."
                                            className="flex-1 text-xs font-medium bg-transparent outline-none text-zinc-900 dark:text-white placeholder:text-zinc-400"
                                        />
                                        {doc.items.length > 1 && (
                                            <button type="button" onClick={() => removeItem(idx)} className="text-zinc-400 hover:text-rose-500 p-1">
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                                        <div className="relative">
                                            {catalog.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCatalogMenuIdx(prev => (prev === idx ? null : idx))}
                                                    className="px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                                                >
                                                    <Package size={10} /> Catalogue <ChevronDown size={10} />
                                                </button>
                                            )}
                                            {catalogMenuIdx === idx && (
                                                <div className="absolute left-0 mt-1 z-30 w-56 max-h-44 overflow-y-auto custom-scrollbar bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1 text-xs">
                                                    {catalog.map(c => (
                                                        <button
                                                            key={c.id}
                                                            type="button"
                                                            onClick={() => applyCatalogItem(idx, c)}
                                                            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-900 flex justify-between items-center gap-2 text-zinc-700 dark:text-zinc-200"
                                                        >
                                                            <span className="truncate">{c.name}</span>
                                                            <span className="font-mono text-[10px] text-zinc-500 shrink-0">{formatCurrency(c.price)}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 font-mono text-xs ml-auto">
                                            <label className="text-[10px] text-zinc-400">Qté</label>
                                            <input
                                                type="number"
                                                step="any"
                                                value={item.qty}
                                                onChange={(e) => updateItemField(idx, 'qty', Number(e.target.value))}
                                                className="w-14 px-2 py-1 bg-zinc-50 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded text-center text-zinc-900 dark:text-white outline-none"
                                            />
                                            <label className="text-[10px] text-zinc-400">PU HT</label>
                                            <input
                                                type="number"
                                                step="any"
                                                value={item.price}
                                                onChange={(e) => updateItemField(idx, 'price', Number(e.target.value))}
                                                className="w-24 px-2 py-1 bg-zinc-50 dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded text-right text-zinc-900 dark:text-white outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={addItem}
                            className="w-full py-2 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg text-[11px] font-mono font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-500 transition-colors"
                        >
                            + Ajouter une ligne
                        </button>
                    </div>

                    <div>
                        <label className="block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1">Conditions / Mentions légales</label>
                        <textarea
                            rows={3}
                            value={doc.notes}
                            onChange={(e) => setDoc(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder="Conditions de paiement, pénalités de retard, mentions TVA..."
                            className="w-full px-3 py-2 bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:border-zinc-500 resize-y"
                        />
                    </div>
                </div>

                {/* APERÇU FEUILLE A4 */}
                <div className={`${mobilePane === 'preview' ? 'flex' : 'hidden'} lg:flex flex-1 bg-zinc-200/60 dark:bg-[#09090b] overflow-auto justify-center p-4 md:p-8`}>
                    <div
                        id="invoice-paper"
                        style={{
                            width: '210mm',
                            minHeight: '297mm',
                            transform: `scale(${zoom})`,
                            transformOrigin: 'top center',
                            boxShadow: '0 10px 40px rgba(0,0,0,0.18)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                        }}
                        className="bg-white text-black p-12 flex flex-col shrink-0 transition-transform duration-150"
                    >
                        <div className="print-content">
                            <div className="flex justify-between items-start mb-12">
                                <div>
                                    {profile?.logo && (
                                        <img src={profile.logo} className="h-16 w-auto object-contain mb-3" alt="Logo" />
                                    )}
                                    <div className={`${profile?.logo ? 'text-xl font-bold' : 'text-3xl font-bold uppercase tracking-tight'} text-slate-900 mb-2`}>
                                        {companyDisplayName}
                                    </div>
                                    <div className="text-xs text-slate-500 leading-relaxed">
                                        {profile?.address && <div>{profile.address}</div>}
                                        {profile?.email_contact && <div>{profile.email_contact}</div>}
                                        {(profile?.phone_contact || profile?.phone) && <div>{profile?.phone_contact || profile?.phone}</div>}
                                    </div>
                                </div>
                                <div className="text-right">
                                    <h1 className="text-4xl font-light text-slate-800 uppercase mb-2 tracking-wide">{isInvoice ? 'Facture' : 'Devis'}</h1>
                                    <p className="font-mono text-lg font-bold text-slate-700">N° {doc.number}</p>
                                    <p className="text-sm text-slate-500 mt-1">Date : {formatDateFR(doc.date)}</p>
                                    {doc.linked_quote_number && (
                                        <p className="text-xs font-bold text-slate-600 mt-1">Devis d&apos;origine N° {doc.linked_quote_number}</p>
                                    )}
                                    <p className="text-sm font-bold text-slate-700 mt-1">
                                        {isInvoice ? 'Échéance : ' : 'Validité : '}
                                        {formatDateFR(doc.dueDate)}
                                    </p>
                                </div>
                            </div>

                            <div className="flex justify-end mb-16">
                                <div className="w-1/3 doc-box text-left pl-4 border-l-4 border-slate-900">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                                        {isInvoice ? 'Facturé à' : 'Adressé à'}
                                    </p>
                                    <p className="text-lg font-bold text-slate-900 leading-tight mb-1">{doc.client_name || 'Nom du client'}</p>
                                    <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">{doc.client_address}</p>
                                </div>
                            </div>

                            <table className="w-full mb-12">
                                <thead>
                                    <tr>
                                        <th className="text-left py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-200">Description</th>
                                        <th className="text-right py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-200">Qté</th>
                                        <th className="text-right py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-200">Prix Unit.</th>
                                        <th className="text-right py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-200">Total HT</th>
                                    </tr>
                                </thead>
                                <tbody className="text-sm text-slate-700">
                                    {doc.items.map((item, i) => (
                                        <tr key={i} className="border-b border-slate-50 last:border-b-0">
                                            <td className="py-4 font-medium">{item.desc || '—'}</td>
                                            <td className="py-4 text-right font-mono">{item.qty}</td>
                                            <td className="py-4 text-right font-mono">{formatCurrency(item.price)}</td>
                                            <td className="py-4 text-right font-mono font-bold text-slate-900">{formatCurrency((Number(item.qty) || 0) * (Number(item.price) || 0))}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="flex justify-end mb-12">
                                <div className="w-1/3 doc-box text-right space-y-3">
                                    <div className="flex justify-between text-xs text-slate-500">
                                        <span>Total HT</span>
                                        <span className="font-mono">{formatCurrency(subTotal)}</span>
                                    </div>
                                    <div className="flex justify-between text-xs text-slate-500">
                                        <span>TVA ({taxRateNum}%)</span>
                                        <span className="font-mono">{formatCurrency(taxAmount)}</span>
                                    </div>
                                    <div className="flex justify-between text-xl font-bold text-slate-900 pt-4 border-t border-slate-900">
                                        <span>Total TTC</span>
                                        <span className="font-mono">{formatCurrency(total)}</span>
                                    </div>
                                    {taxRateNum === 0 && (
                                        <p className="text-[10px] text-slate-400 italic">TVA non applicable</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="invoice-footer border-t border-slate-100 pt-8">
                            <div className="grid grid-cols-2 gap-12 items-end">
                                <div className="text-left">
                                    <p className="font-bold text-slate-800 mb-2 uppercase tracking-wide text-[10px]">Informations de paiement</p>
                                    <div className="text-[11px] text-slate-500 space-y-1">
                                        <p>IBAN : <span className="font-mono text-slate-700 font-bold">{profile?.iban || '—'}</span></p>
                                        <p>BIC : <span className="font-mono text-slate-700 font-bold">{profile?.bic || '—'}</span></p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="font-bold text-slate-800 mb-2 uppercase tracking-wide text-[10px]">Conditions &amp; Mentions</p>
                                    <p className="text-[11px] text-slate-500 whitespace-pre-wrap leading-relaxed italic">{doc.notes}</p>
                                </div>
                            </div>
                            <div className="mt-8 text-center text-[10px] text-slate-400 font-medium tracking-widest uppercase">
                                {companyDisplayName}{legalParts.length > 0 ? ` · ${legalParts.join(' · ')}` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// =========================================================================
// COMPOSANT PRINCIPAL : CLIENT HUB
// =========================================================================
export default function ClientHub({ data, updateData }) {
    const currentUserId = data?.profile?.id;
    const latestDataRef = useRef(data);
    latestDataRef.current = data;

    const [activeTab, setActiveTab] = useState('clients'); // 'clients' | 'quotes' | 'invoices' | 'catalog'
    const [notice, setNotice] = useState(null); // { type: 'success' | 'error', text: string }

    // --- CLIENTS STATE ---
    const [clientModalOpen, setClientModalOpen] = useState(false);
    const [editingClient, setEditingClient] = useState(null);
    const [clientForm, setClientForm] = useState({ name: '', contact_person: '', email: '', phone: '', address: '' });
    const [clientFormError, setClientFormError] = useState('');
    const [clientSearch, setClientSearch] = useState('');
    const [clientSort, setClientSort] = useState('revenue'); // 'revenue' | 'alpha' | 'recent'
    const [deletingClientId, setDeletingClientId] = useState(null);
    const [copiedClientId, setCopiedClientId] = useState(null);

    // --- DOCUMENTS STATE ---
    const [editorState, setEditorState] = useState(null); // { type: 'quote' | 'invoice', initialDoc, prefillClient }
    const [docSearch, setDocSearch] = useState('');
    const [docStatusFilter, setDocStatusFilter] = useState('all');
    const [docSort, setDocSort] = useState('date'); // 'date' | 'due' | 'amount' | 'number'
    const [statusMenuDocId, setStatusMenuDocId] = useState(null);
    const [confirmConvertQuoteId, setConfirmConvertQuoteId] = useState(null);
    const [confirmDeleteDocId, setConfirmDeleteDocId] = useState(null);
    const [accountPromptDoc, setAccountPromptDoc] = useState(null); // Pour choisir le compte si manquant lors du passage en Payée

    // --- CATALOGUE STATE ---
    const [newCatalogItem, setNewCatalogItem] = useState({ name: '', price: '' });
    const [catalogSearch, setCatalogSearch] = useState('');
    const [editingCatalogId, setEditingCatalogId] = useState(null);
    const [editingCatalogDraft, setEditingCatalogDraft] = useState({ name: '', price: '' });
    const [deletingCatalogId, setDeletingCatalogId] = useState(null);

    const statusMenuRef = useRef(null);

    const notify = (text, type = 'success') => {
        setNotice({ text, type });
        setTimeout(() => setNotice(prev => (prev?.text === text ? null : prev)), 3500);
    };

    const commitData = (nextData, dbRequests = null) => {
        latestDataRef.current = nextData;
        updateData(nextData, dbRequests);
    };

    // Données filtrées par utilisateur
    const clients = useMemo(() => {
        return (Array.isArray(data?.clients) ? data.clients : [])
            .filter(c => c && (!c.user_id || !currentUserId || c.user_id === currentUserId));
    }, [data?.clients, currentUserId]);

    const quotes = useMemo(() => {
        return (Array.isArray(data?.quotes) ? data.quotes : [])
            .filter(q => q && (!q.user_id || !currentUserId || q.user_id === currentUserId));
    }, [data?.quotes, currentUserId]);

    const invoices = useMemo(() => {
        return (Array.isArray(data?.invoices) ? data.invoices : [])
            .filter(i => i && (!i.user_id || !currentUserId || i.user_id === currentUserId));
    }, [data?.invoices, currentUserId]);

    const catalog = useMemo(() => {
        return (Array.isArray(data?.catalog) ? data.catalog : [])
            .filter(item => item && (!item.user_id || !currentUserId || item.user_id === currentUserId));
    }, [data?.catalog, currentUserId]);

    const accounts = useMemo(() => {
        return (data?.budget?.accounts || []).filter(a => a && a.id && a.name);
    }, [data?.budget?.accounts]);

    const profile = data?.profile || {};

    // DeepLink depuis GlobalSearch ou NotificationCenter (ouvre directement le devis ou la facture ciblée)
    useEffect(() => {
        const applyDeepLink = (raw = null) => {
            try {
                const parsed = raw || JSON.parse(localStorage.getItem('pendingDeepLink') || 'null');
                if (!parsed || (parsed.type !== 'invoice' && parsed.type !== 'quote' && parsed.type !== 'client')) return;
                if (parsed.timestamp && Date.now() - parsed.timestamp > 15000) {
                    localStorage.removeItem('pendingDeepLink');
                    return;
                }
                if (parsed.type === 'invoice' && parsed.itemId) {
                    localStorage.removeItem('pendingDeepLink');
                    setActiveTab('invoices');
                    const found = invoices.find(i => String(i.id) === String(parsed.itemId));
                    if (found) setEditorState({ type: 'invoice', initialDoc: found, prefillClient: null });
                } else if (parsed.type === 'quote' && parsed.itemId) {
                    localStorage.removeItem('pendingDeepLink');
                    setActiveTab('quotes');
                    const found = quotes.find(q => String(q.id) === String(parsed.itemId));
                    if (found) setEditorState({ type: 'quote', initialDoc: found, prefillClient: null });
                } else {
                    localStorage.removeItem('pendingDeepLink');
                }
            } catch {
                // ignore
            }
        };

        applyDeepLink();
        const onDeepLinkEvt = (e) => applyDeepLink(e?.detail || null);
        window.addEventListener('alife:deeplink', onDeepLinkEvt);
        return () => window.removeEventListener('alife:deeplink', onDeepLinkEvt);
    }, [invoices, quotes]);

    useEffect(() => {
        const onDocClick = (e) => {
            if (statusMenuRef.current && !statusMenuRef.current.contains(e.target)) {
                setStatusMenuDocId(null);
            }
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                if (statusMenuDocId) setStatusMenuDocId(null);
                else if (accountPromptDoc) setAccountPromptDoc(null);
                else if (clientModalOpen) setClientModalOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            window.removeEventListener('keydown', onKey);
        };
    }, [statusMenuDocId, accountPromptDoc, clientModalOpen]);

    // --- KPIs FINANCIERS ---
    const portfolioKpis = useMemo(() => {
        const paidInvoices = invoices.filter(i => i.status === 'Paid');
        const paidRevenue = paidInvoices.reduce((s, i) => s + Number(i.total || 0), 0);

        const sentInvoices = invoices.filter(i => i.status === 'Sent');
        const pendingRevenue = sentInvoices.reduce((s, i) => s + Number(i.total || 0), 0);
        const overdueInvoicesCount = sentInvoices.filter(i => {
            const diff = getOverdueDays(i.dueDate || i.due_date);
            return diff !== null && diff > 0;
        }).length;

        const acceptedQuotes = quotes.filter(q => q.status === 'Accepted');
        const sentQuotes = quotes.filter(q => q.status === 'Sent');
        const quotesPipeline = [...acceptedQuotes, ...sentQuotes].reduce((s, q) => s + Number(q.total || 0), 0);
        const acceptedQuotesTotal = acceptedQuotes.reduce((s, q) => s + Number(q.total || 0), 0);

        return {
            paidRevenue,
            paidCount: paidInvoices.length,
            pendingRevenue,
            sentCount: sentInvoices.length,
            overdueInvoicesCount,
            quotesPipeline,
            acceptedQuotesCount: acceptedQuotes.length,
            acceptedQuotesTotal,
            clientsCount: clients.length,
            catalogCount: catalog.length,
        };
    }, [clients, quotes, invoices, catalog]);

    // --- CLIENTS CALCULÉS & FILTRÉS ---
    const clientStatsMap = useMemo(() => {
        const map = {};
        clients.forEach(c => {
            map[String(c.id)] = { paid: 0, pending: 0, quotesCount: 0, invoicesCount: 0 };
        });
        invoices.forEach(inv => {
            const k = String(inv.client_id || '');
            if (!map[k]) return;
            map[k].invoicesCount += 1;
            if (inv.status === 'Paid') map[k].paid += Number(inv.total || 0);
            if (inv.status === 'Sent') map[k].pending += Number(inv.total || 0);
        });
        quotes.forEach(q => {
            const k = String(q.client_id || '');
            if (!map[k]) return;
            map[k].quotesCount += 1;
        });
        return map;
    }, [clients, invoices, quotes]);

    const filteredClients = useMemo(() => {
        const q = clientSearch.trim().toLowerCase();
        const list = clients.filter(c => {
            if (!q) return true;
            return `${c.name || ''} ${c.contact_person || ''} ${c.email || ''} ${c.phone || ''} ${c.address || ''}`
                .toLowerCase()
                .includes(q);
        });
        return [...list].sort((a, b) => {
            if (clientSort === 'alpha') return (a.name || '').localeCompare(b.name || '', 'fr');
            if (clientSort === 'revenue') {
                const ra = clientStatsMap[String(a.id)]?.paid || 0;
                const rb = clientStatsMap[String(b.id)]?.paid || 0;
                if (rb !== ra) return rb - ra;
            }
            return Number(b.id || 0) - Number(a.id || 0);
        });
    }, [clients, clientSearch, clientSort, clientStatsMap]);

    // --- ACTIONS CLIENTS ---
    const openNewClientModal = () => {
        setEditingClient(null);
        setClientForm({ name: '', contact_person: '', email: '', phone: '', address: '' });
        setClientFormError('');
        setClientModalOpen(true);
    };

    const openEditClientModal = (client) => {
        setEditingClient(client);
        setClientForm({
            name: client.name || '',
            contact_person: client.contact_person || '',
            email: client.email || '',
            phone: client.phone || '',
            address: client.address || '',
        });
        setClientFormError('');
        setClientModalOpen(true);
    };

    const saveClient = (e) => {
        if (e) e.preventDefault();
        if (!clientForm.name.trim()) {
            setClientFormError("Le nom du client ou de l'entreprise est requis.");
            return;
        }
        const latest = latestDataRef.current;
        const clientList = Array.isArray(latest?.clients) ? latest.clients : [];

        if (editingClient) {
            const updatedClient = {
                ...editingClient,
                name: clientForm.name.trim(),
                contact_person: clientForm.contact_person.trim(),
                email: clientForm.email.trim(),
                phone: clientForm.phone.trim(),
                address: clientForm.address.trim(),
            };
            const nextClients = clientList.map(c => (c.id === updatedClient.id ? updatedClient : c));
            commitData(
                { ...latest, clients: nextClients },
                { table: 'clients', id: updatedClient.id, action: 'update', data: mapClientForDB(updatedClient, currentUserId) }
            );
            notify(`Client "${updatedClient.name}" mis à jour.`);
        } else {
            const newClient = {
                id: Date.now(),
                user_id: currentUserId,
                name: clientForm.name.trim(),
                contact_person: clientForm.contact_person.trim(),
                email: clientForm.email.trim(),
                phone: clientForm.phone.trim(),
                address: clientForm.address.trim(),
                status: 'Active',
            };
            commitData(
                { ...latest, clients: [newClient, ...clientList] },
                { table: 'clients', action: 'insert', data: mapClientForDB(newClient, currentUserId) }
            );
            notify(`Client "${newClient.name}" créé.`);
        }
        setClientModalOpen(false);
        setEditingClient(null);
    };

    const confirmDeleteClient = (id) => {
        const latest = latestDataRef.current;
        setDeletingClientId(null);
        commitData(
            { ...latest, clients: (latest?.clients || []).filter(c => c.id !== id) },
            { table: 'clients', id, action: 'delete' }
        );
        notify('Client supprimé.');
    };

    // --- ACTIONS CATALOGUE ---
    const catalogUsageMap = useMemo(() => {
        const usage = {};
        [...quotes, ...invoices].forEach(doc => {
            (doc.items || []).forEach(it => {
                const key = (it.desc || '').trim().toLowerCase();
                if (key) usage[key] = (usage[key] || 0) + 1;
            });
        });
        return usage;
    }, [quotes, invoices]);

    const filteredCatalog = useMemo(() => {
        const q = catalogSearch.trim().toLowerCase();
        if (!q) return catalog;
        return catalog.filter(it => (it.name || '').toLowerCase().includes(q));
    }, [catalog, catalogSearch]);

    const addCatalogItem = (e) => {
        e.preventDefault();
        const priceNum = parseFloat(String(newCatalogItem.price).replace(',', '.'));
        if (!newCatalogItem.name.trim() || Number.isNaN(priceNum) || priceNum < 0) {
            notify('Renseignez un nom et un prix unitaire valide.', 'error');
            return;
        }
        const latest = latestDataRef.current;
        const created = {
            id: Date.now(),
            user_id: currentUserId,
            name: newCatalogItem.name.trim(),
            price: priceNum,
        };
        commitData(
            { ...latest, catalog: [created, ...(latest?.catalog || [])] },
            { table: 'catalog_items', action: 'insert', data: mapCatalogForDB(created, currentUserId) }
        );
        setNewCatalogItem({ name: '', price: '' });
        notify(`Prestation "${created.name}" ajoutée.`);
    };

    const saveCatalogEdit = (id) => {
        const priceNum = parseFloat(String(editingCatalogDraft.price).replace(',', '.'));
        if (!editingCatalogDraft.name.trim() || Number.isNaN(priceNum) || priceNum < 0) {
            notify('Nom et prix valide requis.', 'error');
            return;
        }
        const latest = latestDataRef.current;
        const nextCatalog = (latest?.catalog || []).map(it =>
            it.id === id ? { ...it, name: editingCatalogDraft.name.trim(), price: priceNum } : it
        );
        commitData(
            { ...latest, catalog: nextCatalog },
            { table: 'catalog_items', id, action: 'update', data: { name: editingCatalogDraft.name.trim(), price: priceNum } }
        );
        setEditingCatalogId(null);
        notify('Prestation mise à jour.');
    };

    const confirmDeleteCatalog = (id) => {
        const latest = latestDataRef.current;
        setDeletingCatalogId(null);
        commitData(
            { ...latest, catalog: (latest?.catalog || []).filter(i => i.id !== id) },
            { table: 'catalog_items', id, action: 'delete' }
        );
        notify('Prestation supprimée.');
    };

    // --- ACTIONS DOCUMENTS (DEVIS & FACTURES) ---
    const handleSaveDocument = (finalDoc, isEditing, type) => {
        const isInv = type === 'invoice';
        const listKey = isInv ? 'invoices' : 'quotes';
        const table = isInv ? 'invoices' : 'quotes';
        const dbPayload = isInv ? mapInvoiceForDB(finalDoc, currentUserId) : mapQuoteForDB(finalDoc, currentUserId);
        const latest = latestDataRef.current;
        const currentList = Array.isArray(latest?.[listKey]) ? latest[listKey] : [];

        const nextList = isEditing
            ? currentList.map(d => (d.id === finalDoc.id ? finalDoc : d))
            : [{ ...finalDoc, user_id: currentUserId }, ...currentList];

        commitData(
            { ...latest, [listKey]: nextList },
            isEditing
                ? { table, id: finalDoc.id, action: 'update', data: dbPayload }
                : { table, action: 'insert', data: dbPayload }
        );
        setEditorState(null);
        notify(`${isInv ? 'Facture' : 'Devis'} ${finalDoc.number} enregistré(e).`);
    };

    const duplicateDocument = (doc, type) => {
        const isInv = type === 'invoice';
        const listKey = isInv ? 'invoices' : 'quotes';
        const table = isInv ? 'invoices' : 'quotes';
        const latest = latestDataRef.current;
        const currentList = Array.isArray(latest?.[listKey]) ? latest[listKey] : [];
        const newNum = generateDocNumber(type, currentList);
        const copyDoc = {
            ...doc,
            id: Date.now(),
            user_id: currentUserId,
            number: newNum,
            status: 'Draft',
            date: toLocalISO(),
            dueDate: addDaysLocalISO(30),
        };
        const dbPayload = isInv ? mapInvoiceForDB(copyDoc, currentUserId) : mapQuoteForDB(copyDoc, currentUserId);
        commitData(
            { ...latest, [listKey]: [copyDoc, ...currentList] },
            { table, action: 'insert', data: dbPayload }
        );
        notify(`${isInv ? 'Facture' : 'Devis'} dupliqué(e) sous ${newNum}.`);
    };

    const convertQuoteToInvoice = (quote) => {
        const latest = latestDataRef.current;
        const currentInvoices = Array.isArray(latest?.invoices) ? latest.invoices : [];
        const currentQuotes = Array.isArray(latest?.quotes) ? latest.quotes : [];
        const newNumber = generateDocNumber('invoice', currentInvoices);

        const newInvoice = {
            id: Date.now(),
            user_id: currentUserId,
            number: newNumber,
            client_id: quote.client_id || null,
            client_name: quote.client_name || '',
            client_address: quote.client_address || '',
            date: toLocalISO(),
            dueDate: addDaysLocalISO(30),
            items: Array.isArray(quote.items) ? quote.items.map(it => ({ ...it })) : [],
            total: Number(quote.total || 0),
            taxRate: inferTaxRate(quote),
            status: 'Draft',
            target_account_id: accounts[0]?.id || '',
            notes: 'Paiement à réception.',
            linked_quote_number: quote.number,
        };

        const nextQuotes = currentQuotes.map(q => (q.id === quote.id ? { ...q, status: 'Invoiced' } : q));
        setConfirmConvertQuoteId(null);

        commitData(
            { ...latest, invoices: [newInvoice, ...currentInvoices], quotes: nextQuotes },
            [
                { table: 'invoices', action: 'insert', data: mapInvoiceForDB(newInvoice, currentUserId) },
                { table: 'quotes', id: quote.id, action: 'update', data: { status: 'Invoiced' } },
            ]
        );
        setActiveTab('invoices');
        notify(`Facture brouillon ${newNumber} générée depuis le devis ${quote.number}.`);
    };

    const applyDocumentStatus = (doc, type, newStatus, explicitAccountId = null) => {
        const isInv = type === 'invoice';
        const listKey = isInv ? 'invoices' : 'quotes';
        const table = isInv ? 'invoices' : 'quotes';
        const latest = latestDataRef.current;
        const currentList = Array.isArray(latest?.[listKey]) ? latest[listKey] : [];
        const targetAccId = explicitAccountId || doc.target_account_id;

        if (isInv && newStatus === 'Paid' && doc.status !== 'Paid') {
            const accountValid = accounts.some(a => String(a.id) === String(targetAccId));
            if (!accountValid) {
                setStatusMenuDocId(null);
                setAccountPromptDoc({ doc, newStatus });
                return;
            }
        }

        const nextList = currentList.map(d =>
            d.id === doc.id
                ? { ...d, status: newStatus, ...(targetAccId && isInv ? { target_account_id: targetAccId } : {}) }
                : d
        );

        const dbRequests = [
            {
                table,
                id: doc.id,
                action: 'update',
                data: {
                    status: newStatus,
                    ...(targetAccId && isInv ? { target_account_id: targetAccId } : {}),
                },
            },
        ];

        let nextBudget = latest?.budget;
        let msg = `Statut mis à jour : ${STATUS_LABELS[newStatus] || newStatus}.`;

        if (isInv && newStatus === 'Paid' && doc.status !== 'Paid') {
            const existingTxs = latest?.budget?.transactions || [];
            const alreadyRecorded = existingTxs.some(t => String(t.description || '').startsWith(`Facture ${doc.number} -`));

            if (!alreadyRecorded) {
                const newTxId = Date.now();
                const txDate = toLocalISO();
                const txDesc = `Facture ${doc.number} - ${doc.client_name}`;
                const txAmount = Number(doc.total || 0);

                const newTxState = {
                    id: newTxId,
                    user_id: currentUserId,
                    date: txDate,
                    amount: txAmount,
                    type: 'income',
                    description: txDesc,
                    accountId: targetAccId,
                    account_id: targetAccId,
                    archived: false,
                    category: 'autre',
                };

                nextBudget = {
                    ...latest.budget,
                    transactions: [newTxState, ...existingTxs],
                };
                dbRequests.push({
                    table: 'transactions',
                    action: 'insert',
                    data: {
                        id: newTxId,
                        user_id: currentUserId,
                        date: txDate,
                        amount: txAmount,
                        type: 'income',
                        description: txDesc,
                        account_id: targetAccId,
                        archived: false,
                        category: 'autre',
                    },
                });
                msg = `Facture ${doc.number} payée · ${formatCurrency(txAmount)} crédités dans Budget.`;
            } else {
                msg = `Facture ${doc.number} marquée payée (écriture déjà présente dans Budget).`;
            }
        } else if (isInv && doc.status === 'Paid' && newStatus !== 'Paid') {
            msg = `Statut changé (${STATUS_LABELS[newStatus]}). Pensez à vérifier l'écriture dans Budget si besoin.`;
        }

        setStatusMenuDocId(null);
        setAccountPromptDoc(null);
        commitData({ ...latest, [listKey]: nextList, budget: nextBudget }, dbRequests);
        notify(msg);
    };

    const confirmDeleteDoc = (id, type) => {
        const isInv = type === 'invoice';
        const listKey = isInv ? 'invoices' : 'quotes';
        const table = isInv ? 'invoices' : 'quotes';
        const latest = latestDataRef.current;
        setConfirmDeleteDocId(null);
        commitData(
            { ...latest, [listKey]: (latest?.[listKey] || []).filter(d => d.id !== id) },
            { table, id, action: 'delete' }
        );
        notify(`${isInv ? 'Facture' : 'Devis'} supprimé(e).`);
    };

    // --- LISTE FILTRÉE / TRIÉE POUR DEVIS / FACTURES ---
    const isDocTab = activeTab === 'quotes' || activeTab === 'invoices';
    const currentDocType = activeTab === 'invoices' ? 'invoice' : 'quote';

    const filteredSortedDocs = useMemo(() => {
        if (!isDocTab) return [];
        const src = currentDocType === 'invoice' ? invoices : quotes;
        const q = docSearch.trim().toLowerCase();

        const filtered = src.filter(d => {
            if (docStatusFilter === 'overdue') {
                const overdueDays = getOverdueDays(d.dueDate || d.due_date);
                if (d.status !== 'Sent' || overdueDays === null || overdueDays <= 0) return false;
            } else if (docStatusFilter !== 'all' && d.status !== docStatusFilter) {
                return false;
            }

            if (q) {
                const itemsTxt = (d.items || []).map(it => it.desc || '').join(' ');
                if (!`${d.number || ''} ${d.client_name || ''} ${itemsTxt}`.toLowerCase().includes(q)) return false;
            }
            return true;
        });

        return [...filtered].sort((a, b) => {
            if (docSort === 'amount') return Number(b.total || 0) - Number(a.total || 0);
            if (docSort === 'number') return (b.number || '').localeCompare(a.number || '', 'fr');
            if (docSort === 'due') {
                const da = normalizeDateInput(a.dueDate || a.due_date);
                const db = normalizeDateInput(b.dueDate || b.due_date);
                if (da && db) return da.localeCompare(db);
                if (da) return -1;
                if (db) return 1;
            }
            const ca = normalizeDateInput(a.date);
            const cb = normalizeDateInput(b.date);
            if (cb !== ca) return cb.localeCompare(ca);
            return Number(b.id || 0) - Number(a.id || 0);
        });
    }, [isDocTab, currentDocType, invoices, quotes, docSearch, docStatusFilter, docSort]);

    const inputClass = 'w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:border-zinc-500';
    const labelClass = 'block text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 mb-1.5';

    return (
        <div className="fade-in p-6 md:p-8 pb-24 w-full max-w-[1920px] mx-auto space-y-6">
            {/* ÉDITEUR DE DOCUMENT A4 */}
            {editorState && (
                <DocumentEditor
                    type={editorState.type}
                    initialDoc={editorState.initialDoc}
                    prefillClient={editorState.prefillClient}
                    onClose={() => setEditorState(null)}
                    clients={clients}
                    catalog={catalog}
                    accounts={accounts}
                    profile={profile}
                    existingDocs={editorState.type === 'invoice' ? invoices : quotes}
                    onSave={(finalDoc, isEditing) => handleSaveDocument(finalDoc, isEditing, editorState.type)}
                />
            )}

            {/* MODALE SÉLECTION COMPTE POUR PAIEMENT */}
            {accountPromptDoc && (
                <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setAccountPromptDoc(null)}>
                    <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl">
                        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                                <Wallet size={14} /> Choisir le compte d&apos;encaissement
                            </h4>
                            <button onClick={() => setAccountPromptDoc(null)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                            La facture <strong className="text-zinc-900 dark:text-white font-mono">{accountPromptDoc.doc.number}</strong> ({formatCurrency(accountPromptDoc.doc.total)}) n&apos;a pas de compte bancaire associé. Sélectionnez où créditer l&apos;encaissement :
                        </p>
                        {accounts.length === 0 ? (
                            <p className="text-xs font-mono text-rose-500">Aucun compte bancaire créé dans Budget. Créez-en un d&apos;abord dans le module Budget.</p>
                        ) : (
                            <div className="space-y-1.5">
                                {accounts.map(acc => (
                                    <button
                                        key={acc.id}
                                        type="button"
                                        onClick={() => applyDocumentStatus(accountPromptDoc.doc, 'invoice', accountPromptDoc.newStatus, acc.id)}
                                        className="w-full text-left px-3.5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] hover:border-zinc-400 text-xs font-mono font-bold text-zinc-900 dark:text-white flex justify-between items-center"
                                    >
                                        <span>{acc.name}</span>
                                        <ArrowUpRight size={13} className="text-zinc-400" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODALE CLIENT (CRÉATION / ÉDITION) */}
            {clientModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setClientModalOpen(false)}>
                    <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-[#111113] w-full max-w-xl rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
                        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-2">
                                <Users size={15} />
                                {editingClient ? 'Modifier la fiche client' : 'Nouveau client'}
                            </h3>
                            <button onClick={() => setClientModalOpen(false)} className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"><X size={16} /></button>
                        </div>

                        <form onSubmit={saveClient} className="p-5 space-y-4">
                            {clientFormError && (
                                <p className="text-xs font-mono text-rose-500 flex items-center gap-1.5"><AlertCircle size={13} /> {clientFormError}</p>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelClass}>Entreprise / Nom *</label>
                                    <input
                                        type="text"
                                        autoFocus
                                        required
                                        value={clientForm.name}
                                        onChange={(e) => setClientForm(p => ({ ...p, name: e.target.value }))}
                                        className={inputClass}
                                        placeholder="Ex : Studio Alpha"
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Contact principal</label>
                                    <input
                                        type="text"
                                        value={clientForm.contact_person}
                                        onChange={(e) => setClientForm(p => ({ ...p, contact_person: e.target.value }))}
                                        className={inputClass}
                                        placeholder="Ex : Jeanne Dupont"
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Email</label>
                                    <input
                                        type="email"
                                        value={clientForm.email}
                                        onChange={(e) => setClientForm(p => ({ ...p, email: e.target.value }))}
                                        className={inputClass}
                                        placeholder="contact@entreprise.fr"
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Téléphone</label>
                                    <input
                                        type="text"
                                        value={clientForm.phone}
                                        onChange={(e) => setClientForm(p => ({ ...p, phone: e.target.value }))}
                                        className={inputClass}
                                        placeholder="06 00 00 00 00"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label className={labelClass}>Adresse de facturation</label>
                                    <input
                                        type="text"
                                        value={clientForm.address}
                                        onChange={(e) => setClientForm(p => ({ ...p, address: e.target.value }))}
                                        className={inputClass}
                                        placeholder="10 Rue de la République, 75001 Paris"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                                <button type="button" onClick={() => setClientModalOpen(false)} className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
                                    Annuler
                                </button>
                                <button type="submit" className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold uppercase hover:opacity-90">
                                    Enregistrer
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* EN-TÊTE + ONGLETS */}
            <div className="flex flex-wrap justify-between items-center gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
                <div>
                    <h2 className="text-2xl font-black tracking-tight text-zinc-900 dark:text-white flex items-center gap-2.5">
                        <Users size={22} /> Gestion Clients
                    </h2>
                    <p className="text-xs font-mono text-zinc-500 mt-1">
                        Répertoire clients, devis, facturation A4 et suivi des encaissements
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#111113] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono text-xs">
                    {[
                        { id: 'clients', label: `Clients (${clients.length})` },
                        { id: 'quotes', label: `Devis (${quotes.length})` },
                        { id: 'invoices', label: `Factures (${invoices.length})` },
                        { id: 'catalog', label: `Offres (${catalog.length})` },
                    ].map(tab => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                setActiveTab(tab.id);
                                setDocStatusFilter('all');
                                setDocSearch('');
                            }}
                            className={`px-3 py-1.5 rounded-md font-bold transition-colors ${activeTab === tab.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {notice && (
                <div className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs font-mono ${notice.type === 'error' ? 'border-rose-500/30 bg-rose-500/10 text-rose-500' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'}`}>
                    <span className="flex items-center gap-2">
                        {notice.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
                        {notice.text}
                    </span>
                    <button onClick={() => setNotice(null)}><X size={14} /></button>
                </div>
            )}

            {/* 4 KPIs FINANCIERS */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">CA Encaissé</span>
                    <p className="text-2xl font-black font-mono text-emerald-500 mt-1">{formatCurrency(portfolioKpis.paidRevenue)}</p>
                    <p className="text-[10px] font-mono text-zinc-400 mt-0.5">{portfolioKpis.paidCount} facture{portfolioKpis.paidCount > 1 ? 's' : ''} payée{portfolioKpis.paidCount > 1 ? 's' : ''}</p>
                </div>
                <div className={`p-4 rounded-xl border ${portfolioKpis.overdueInvoicesCount > 0 ? 'bg-rose-500/5 border-rose-500/30' : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800'}`}>
                    <span className={`text-[10px] font-mono uppercase tracking-wider ${portfolioKpis.overdueInvoicesCount > 0 ? 'text-rose-500' : 'text-zinc-500'}`}>En attente de paiement</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{formatCurrency(portfolioKpis.pendingRevenue)}</p>
                    <p className={`text-[10px] font-mono mt-0.5 ${portfolioKpis.overdueInvoicesCount > 0 ? 'text-rose-500 font-bold' : 'text-zinc-400'}`}>
                        {portfolioKpis.sentCount} envoyée{portfolioKpis.sentCount > 1 ? 's' : ''} {portfolioKpis.overdueInvoicesCount > 0 ? `· ${portfolioKpis.overdueInvoicesCount} en retard` : ''}
                    </p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Pipe Devis (En cours)</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">{formatCurrency(portfolioKpis.quotesPipeline)}</p>
                    <p className="text-[10px] font-mono text-zinc-400 mt-0.5">
                        {portfolioKpis.acceptedQuotesCount > 0 ? `${formatCurrency(portfolioKpis.acceptedQuotesTotal)} acceptés à facturer` : 'Aucun devis accepté en attente'}
                    </p>
                </div>
                <div className="bg-white dark:bg-[#111113] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">Portefeuille &amp; Offres</span>
                    <p className="text-2xl font-black font-mono text-zinc-900 dark:text-white mt-1">
                        {portfolioKpis.clientsCount} <span className="text-xs font-normal text-zinc-400">clients · {portfolioKpis.catalogCount} offres</span>
                    </p>
                </div>
            </div>

            {/* ============================================================== */}
            {/* ONGLET CLIENTS */}
            {/* ============================================================== */}
            {activeTab === 'clients' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="text"
                                    value={clientSearch}
                                    onChange={(e) => setClientSearch(e.target.value)}
                                    placeholder="Rechercher nom, contact, email..."
                                    className="w-64 pl-9 pr-7 py-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                />
                                {clientSearch && (
                                    <button onClick={() => setClientSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400">
                                        <X size={12} />
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center gap-0.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[10px] font-mono">
                                {[
                                    { id: 'revenue', label: 'CA' },
                                    { id: 'alpha', label: 'A–Z' },
                                    { id: 'recent', label: 'Récents' },
                                ].map(s => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setClientSort(s.id)}
                                        className={`px-2.5 py-1 rounded font-bold ${clientSort === s.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={openNewClientModal}
                            className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 hover:opacity-90"
                        >
                            <Plus size={15} /> Nouveau Client
                        </button>
                    </div>

                    {filteredClients.length === 0 ? (
                        <div className="text-center py-20 bg-white dark:bg-[#111113] rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800">
                            <Users size={36} className="mx-auto text-zinc-300 dark:text-zinc-700 mb-3" />
                            <p className="text-xs font-mono uppercase tracking-wider text-zinc-400 mb-4">
                                {clients.length === 0 ? 'Aucun client enregistré' : 'Aucun client correspondant'}
                            </p>
                            {clients.length === 0 && (
                                <button onClick={openNewClientModal} className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-xs font-mono font-bold">
                                    + Ajouter votre premier client
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredClients.map(client => {
                                const cStats = clientStatsMap[String(client.id)] || { paid: 0, pending: 0, quotesCount: 0, invoicesCount: 0 };
                                return (
                                    <div key={client.id} className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between gap-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors group">
                                        <div>
                                            <div className="flex items-start justify-between gap-3 mb-4">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-11 h-11 rounded-lg bg-zinc-100 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-900 dark:text-white font-mono font-bold text-sm shrink-0">
                                                        {getInitials(client.name)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h4 className="font-bold text-zinc-900 dark:text-white text-base truncate">{client.name}</h4>
                                                        <p className="text-xs font-mono text-zinc-500 truncate">{client.contact_person || 'Contact non précisé'}</p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditClientModal(client)}
                                                        className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                        title="Modifier"
                                                    >
                                                        <Pencil size={13} />
                                                    </button>
                                                    {deletingClientId === client.id ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => confirmDeleteClient(client.id)}
                                                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-mono font-bold"
                                                        >
                                                            Confirmer
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeletingClientId(client.id)}
                                                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-400 hover:text-rose-500"
                                                            title="Supprimer"
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 mb-4">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="flex items-center gap-2 min-w-0">
                                                        <Mail size={13} className="text-zinc-400 shrink-0" />
                                                        <span className="truncate">{client.email || '—'}</span>
                                                    </span>
                                                    {client.email && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard?.writeText(client.email);
                                                                setCopiedClientId(client.id);
                                                                setTimeout(() => setCopiedClientId(prev => (prev === client.id ? null : prev)), 1500);
                                                            }}
                                                            className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white shrink-0"
                                                            title="Copier l'email"
                                                        >
                                                            {copiedClientId === client.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                                        </button>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Phone size={13} className="text-zinc-400 shrink-0" />
                                                    <span className="font-mono">{client.phone || '—'}</span>
                                                </div>
                                                <div className="flex items-start gap-2">
                                                    <MapPin size={13} className="text-zinc-400 shrink-0 mt-0.5" />
                                                    <span className="line-clamp-2 text-[11px]">{client.address || 'Adresse non renseignée'}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="space-y-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
                                            <div className="grid grid-cols-3 gap-2 text-center bg-zinc-50 dark:bg-[#09090b] p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 font-mono">
                                                <div>
                                                    <span className="block text-[9px] text-zinc-400 uppercase">Encaissé</span>
                                                    <span className="text-xs font-bold text-emerald-500">{formatCurrency(cStats.paid)}</span>
                                                </div>
                                                <div>
                                                    <span className="block text-[9px] text-zinc-400 uppercase">Attente</span>
                                                    <span className="text-xs font-bold text-zinc-900 dark:text-white">{formatCurrency(cStats.pending)}</span>
                                                </div>
                                                <div>
                                                    <span className="block text-[9px] text-zinc-400 uppercase">Docs</span>
                                                    <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">{cStats.quotesCount}D · {cStats.invoicesCount}F</span>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditorState({ type: 'quote', initialDoc: null, prefillClient: client })}
                                                    className="py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 font-bold"
                                                >
                                                    + Devis
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setEditorState({ type: 'invoice', initialDoc: null, prefillClient: client })}
                                                    className="py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] hover:opacity-90 font-bold"
                                                >
                                                    + Facture
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ============================================================== */}
            {/* ONGLET DEVIS OU FACTURES */}
            {/* ============================================================== */}
            {isDocTab && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111113] p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                        <div className="flex flex-wrap items-center gap-1 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[11px] font-mono">
                            {(currentDocType === 'invoice'
                                ? ['all', 'Draft', 'Sent', 'overdue', 'Paid']
                                : ['all', 'Draft', 'Sent', 'Accepted', 'Invoiced', 'Rejected']
                            ).map(st => (
                                <button
                                    key={st}
                                    type="button"
                                    onClick={() => setDocStatusFilter(st)}
                                    className={`px-2.5 py-1 rounded font-bold transition-colors ${docStatusFilter === st ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                >
                                    {st === 'all' ? 'Tout' : st === 'overdue' ? 'En retard' : (STATUS_LABELS[st] || st)}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-0.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 p-1 rounded-lg text-[10px] font-mono">
                                {[
                                    { id: 'date', label: 'Récentes' },
                                    { id: 'due', label: 'Échéance' },
                                    { id: 'amount', label: 'Montant' },
                                    { id: 'number', label: 'N°' },
                                ].map(s => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setDocSort(s.id)}
                                        className={`px-2 py-1 rounded font-bold ${docSort === s.id ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}`}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>

                            <div className="relative">
                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                                <input
                                    type="text"
                                    value={docSearch}
                                    onChange={(e) => setDocSearch(e.target.value)}
                                    placeholder="N°, client, prestation..."
                                    className="w-48 pl-8 pr-7 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                                />
                                {docSearch && (
                                    <button onClick={() => setDocSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400"><X size={12} /></button>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => setEditorState({ type: currentDocType, initialDoc: null, prefillClient: null })}
                                className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 hover:opacity-90"
                            >
                                <Plus size={14} /> {currentDocType === 'invoice' ? 'Nouvelle facture' : 'Nouveau devis'}
                            </button>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-visible">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm text-zinc-700 dark:text-zinc-300">
                                <thead className="bg-zinc-50 dark:bg-[#09090b] border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 uppercase font-mono font-bold text-[10px] tracking-wider">
                                    <tr>
                                        <th className="p-4">Numéro</th>
                                        <th className="p-4">Client</th>
                                        <th className="p-4">Émission</th>
                                        <th className="p-4">{currentDocType === 'invoice' ? 'Échéance' : 'Validité'}</th>
                                        <th className="p-4 text-right">Montant TTC</th>
                                        <th className="p-4 text-center">Statut</th>
                                        <th className="p-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                    {filteredSortedDocs.length === 0 && (
                                        <tr>
                                            <td colSpan="7" className="p-12 text-center font-mono text-xs text-zinc-400">
                                                Aucun document correspondant.
                                            </td>
                                        </tr>
                                    )}
                                    {filteredSortedDocs.map(doc => {
                                        const overdueDays = getOverdueDays(doc.dueDate || doc.due_date);
                                        const isOverdue = doc.status === 'Sent' && overdueDays !== null && overdueDays > 0;
                                        const availableStatuses = currentDocType === 'invoice'
                                            ? ['Draft', 'Sent', 'Paid']
                                            : ['Draft', 'Sent', 'Accepted', 'Invoiced', 'Rejected'];

                                        return (
                                            <tr key={doc.id} className="hover:bg-zinc-50 dark:hover:bg-[#09090b]/60 transition-colors group">
                                                <td
                                                    onClick={() => setEditorState({ type: currentDocType, initialDoc: doc, prefillClient: null })}
                                                    className="p-4 font-mono font-bold text-xs text-zinc-900 dark:text-white cursor-pointer whitespace-nowrap"
                                                >
                                                    {doc.number}
                                                </td>
                                                <td
                                                    onClick={() => setEditorState({ type: currentDocType, initialDoc: doc, prefillClient: null })}
                                                    className="p-4 font-medium text-zinc-900 dark:text-white cursor-pointer"
                                                >
                                                    {doc.client_name || 'Client non défini'}
                                                </td>
                                                <td className="p-4 font-mono text-xs text-zinc-500 whitespace-nowrap">{formatDateFR(doc.date)}</td>
                                                <td className="p-4 font-mono text-xs whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={isOverdue ? 'text-rose-500 font-bold' : 'text-zinc-500'}>
                                                            {formatDateFR(doc.dueDate || doc.due_date)}
                                                        </span>
                                                        {isOverdue && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-500 text-[9px] font-bold uppercase">
                                                                {currentDocType === 'invoice' ? `RETARD ${overdueDays}J` : 'EXPIRÉ'}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="p-4 text-right font-mono font-bold text-zinc-900 dark:text-white whitespace-nowrap">
                                                    {formatCurrency(doc.total)}
                                                </td>
                                                <td className="p-4 text-center relative">
                                                    <div ref={statusMenuDocId === doc.id ? statusMenuRef : null} className="inline-block relative">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setStatusMenuDocId(prev => (prev === doc.id ? null : doc.id));
                                                            }}
                                                            className={`px-2.5 py-1 rounded border text-[10px] font-mono font-bold uppercase inline-flex items-center gap-1 ${STATUS_BADGE_CLASSES[doc.status] || STATUS_BADGE_CLASSES.Draft}`}
                                                        >
                                                            {STATUS_LABELS[doc.status] || doc.status}
                                                            <ChevronDown size={10} />
                                                        </button>
                                                        {statusMenuDocId === doc.id && (
                                                            <div className="absolute left-1/2 -translate-x-1/2 mt-1 w-36 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-1 z-30 text-left font-mono text-[11px]">
                                                                {availableStatuses.map(st => (
                                                                    <button
                                                                        key={st}
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            applyDocumentStatus(doc, currentDocType, st);
                                                                        }}
                                                                        className={`w-full text-left px-2.5 py-1.5 rounded font-bold ${doc.status === st ? 'bg-zinc-900 dark:bg-white text-white dark:text-[#09090b]' : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'}`}
                                                                    >
                                                                        {STATUS_LABELS[st]}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="p-4 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditorState({ type: currentDocType, initialDoc: doc, prefillClient: null })}
                                                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                            title="Ouvrir / Aperçu PDF"
                                                        >
                                                            <Pencil size={13} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => duplicateDocument(doc, currentDocType)}
                                                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                            title="Dupliquer"
                                                        >
                                                            <CopyPlus size={13} />
                                                        </button>
                                                        {currentDocType === 'quote' && (
                                                            confirmConvertQuoteId === doc.id ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => convertQuoteToInvoice(doc)}
                                                                    className="px-2 py-1 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] text-[10px] font-mono font-bold"
                                                                >
                                                                    Facturer ?
                                                                </button>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setConfirmConvertQuoteId(doc.id)}
                                                                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                                                                    title="Convertir en Facture"
                                                                >
                                                                    <ArrowRightLeft size={13} />
                                                                </button>
                                                            )
                                                        )}
                                                        {confirmDeleteDocId === doc.id ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => confirmDeleteDoc(doc.id, currentDocType)}
                                                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-mono font-bold"
                                                            >
                                                                OK
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmDeleteDocId(doc.id)}
                                                                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-500 hover:text-rose-500"
                                                                title="Supprimer"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================== */}
            {/* ONGLET CATALOGUE / OFFRES */}
            {/* ============================================================== */}
            {activeTab === 'catalog' && (
                <div className="space-y-4">
                    <form onSubmit={addCatalogItem} className="bg-white dark:bg-[#111113] p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
                        <div className="flex-1 flex items-center gap-2.5 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg">
                            <Package size={15} className="text-zinc-400 shrink-0" />
                            <input
                                type="text"
                                value={newCatalogItem.name}
                                onChange={(e) => setNewCatalogItem(p => ({ ...p, name: e.target.value }))}
                                placeholder="Désignation du service ou produit..."
                                className="flex-1 bg-transparent outline-none text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400"
                            />
                        </div>
                        <div className="flex items-center gap-2 px-3 py-2 bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg md:w-44">
                            <span className="text-xs font-mono text-zinc-400">€ HT</span>
                            <input
                                type="number"
                                step="any"
                                value={newCatalogItem.price}
                                onChange={(e) => setNewCatalogItem(p => ({ ...p, price: e.target.value }))}
                                placeholder="0.00"
                                className="flex-1 w-full bg-transparent outline-none font-mono text-xs text-right text-zinc-900 dark:text-white"
                            />
                        </div>
                        <button type="submit" className="px-5 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-[#09090b] rounded-lg text-xs font-mono font-bold uppercase hover:opacity-90 flex items-center justify-center gap-1.5">
                            <Plus size={14} /> Ajouter au catalogue
                        </button>
                    </form>

                    {catalog.length > 0 && (
                        <div className="relative w-full md:w-72">
                            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <input
                                type="text"
                                value={catalogSearch}
                                onChange={(e) => setCatalogSearch(e.target.value)}
                                placeholder="Filtrer les prestations..."
                                className="w-full pl-8 pr-7 py-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-900 dark:text-white outline-none focus:border-zinc-500"
                            />
                            {catalogSearch && (
                                <button onClick={() => setCatalogSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400"><X size={12} /></button>
                            )}
                        </div>
                    )}

                    <div className="bg-white dark:bg-[#111113] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-zinc-50 dark:bg-[#09090b] border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                                <tr>
                                    <th className="px-5 py-3.5">Désignation</th>
                                    <th className="px-5 py-3.5 text-center">Utilisations</th>
                                    <th className="px-5 py-3.5 text-right">Prix Unitaire HT</th>
                                    <th className="px-5 py-3.5 text-right w-32">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                                {filteredCatalog.length === 0 && (
                                    <tr>
                                        <td colSpan="4" className="p-12 text-center font-mono text-xs text-zinc-400">
                                            {catalog.length === 0 ? 'Votre catalogue est vide.' : 'Aucune prestation correspondante.'}
                                        </td>
                                    </tr>
                                )}
                                {filteredCatalog.map(item => {
                                    const isEditing = editingCatalogId === item.id;
                                    const uses = catalogUsageMap[(item.name || '').trim().toLowerCase()] || 0;
                                    return (
                                        <tr key={item.id} className="hover:bg-zinc-50 dark:hover:bg-[#09090b]/60 transition-colors">
                                            <td className="px-5 py-3.5 font-medium text-zinc-900 dark:text-white">
                                                {isEditing ? (
                                                    <input
                                                        type="text"
                                                        value={editingCatalogDraft.name}
                                                        onChange={(e) => setEditingCatalogDraft(p => ({ ...p, name: e.target.value }))}
                                                        className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 rounded text-xs outline-none"
                                                    />
                                                ) : (
                                                    item.name
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 text-center font-mono text-xs text-zinc-400">
                                                {uses > 0 ? `${uses} doc${uses > 1 ? 's' : ''}` : '—'}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-mono font-bold text-zinc-900 dark:text-white">
                                                {isEditing ? (
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        value={editingCatalogDraft.price}
                                                        onChange={(e) => setEditingCatalogDraft(p => ({ ...p, price: e.target.value }))}
                                                        className="w-28 px-2.5 py-1.5 bg-zinc-50 dark:bg-[#09090b] border border-zinc-300 dark:border-zinc-700 rounded text-xs text-right outline-none"
                                                    />
                                                ) : (
                                                    formatCurrency(item.price)
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-1">
                                                    {isEditing ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => saveCatalogEdit(item.id)}
                                                                className="p-1.5 rounded-lg bg-emerald-500 text-white"
                                                                title="Valider"
                                                            >
                                                                <Check size={13} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingCatalogId(null)}
                                                                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500"
                                                                title="Annuler"
                                                            >
                                                                <X size={13} />
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingCatalogId(item.id);
                                                                    setEditingCatalogDraft({ name: item.name || '', price: String(item.price ?? 0) });
                                                                }}
                                                                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                                                title="Modifier"
                                                            >
                                                                <Pencil size={13} />
                                                            </button>
                                                            {deletingCatalogId === item.id ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => confirmDeleteCatalog(item.id)}
                                                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-mono font-bold"
                                                                >
                                                                    OK
                                                                </button>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setDeletingCatalogId(item.id)}
                                                                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-zinc-400 hover:text-rose-500"
                                                                    title="Supprimer"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
