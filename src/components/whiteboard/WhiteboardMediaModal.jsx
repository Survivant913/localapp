import { useState, useEffect } from 'react';
import { X, Image as ImageIcon, Link2, Upload } from 'lucide-react';

export const compressImageFileToDataUrl = (file, maxDim = 1100, quality = 0.82) => {
    return new Promise((resolve, reject) => {
        if (!file || !file.type?.startsWith('image/')) {
            reject(new Error('Fichier image non valide'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Lecture image impossible'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Décodage image impossible'));
            img.onload = () => {
                let w = img.naturalWidth || 800;
                let h = img.naturalHeight || 600;
                const scale = Math.min(1, maxDim / Math.max(w, h));
                w = Math.max(40, Math.round(w * scale));
                h = Math.max(40, Math.round(h * scale));

                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve({ src: String(reader.result), width: Math.min(480, w), height: Math.min(360, h) });
                    return;
                }
                ctx.drawImage(img, 0, 0, w, h);
                let dataUrl = canvas.toDataURL('image/webp', quality);
                if (!dataUrl.startsWith('data:image/webp')) {
                    dataUrl = canvas.toDataURL('image/jpeg', quality);
                }
                const boxScale = Math.min(1, 420 / Math.max(w, h));
                resolve({
                    src: dataUrl,
                    width: Math.max(140, Math.round(w * boxScale)),
                    height: Math.max(100, Math.round(h * boxScale)),
                });
            };
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
};

export default function WhiteboardMediaModal({ initialTab = 'image', onAddImage, onAddLink, onClose }) {
    const [tab, setTab] = useState(initialTab);
    const [imageUrl, setImageUrl] = useState('');
    const [imageCaption, setImageCaption] = useState('');
    const [linkUrl, setLinkUrl] = useState('');
    const [linkTitle, setLinkTitle] = useState('');
    const [linkNote, setLinkNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBusy(true);
        setErr('');
        try {
            const compressed = await compressImageFileToDataUrl(file);
            onAddImage({
                src: compressed.src,
                width: compressed.width,
                height: compressed.height,
                caption: imageCaption.trim() || file.name.replace(/\.[^/.]+$/, ''),
            });
            onClose();
        } catch (error) {
            setErr(error.message || 'Import image impossible.');
        } finally {
            setBusy(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setErr('');
        if (tab === 'image') {
            const clean = imageUrl.trim();
            if (!/^https?:\/\//i.test(clean)) {
                setErr('Entrez une URL commençant par https:// ou importez un fichier.');
                return;
            }
            onAddImage({ src: clean, caption: imageCaption.trim(), width: 340, height: 240 });
            onClose();
            return;
        }

        const rawUrl = linkUrl.trim();
        if (!rawUrl) {
            setErr('Entrez une adresse web.');
            return;
        }
        const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        onAddLink({ url: normalizedUrl, title: linkTitle.trim(), note: linkNote.trim() });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
            <div
                className="w-full max-w-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#09090b] p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-mono">
                        <button
                            type="button"
                            onClick={() => setTab('image')}
                            className={`px-3 py-1 rounded-lg flex items-center gap-1.5 transition-colors ${
                                tab === 'image' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white font-bold shadow-sm' : 'text-zinc-500'
                            }`}
                        >
                            <ImageIcon size={13} /> Image
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('link')}
                            className={`px-3 py-1 rounded-lg flex items-center gap-1.5 transition-colors ${
                                tab === 'link' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white font-bold shadow-sm' : 'text-zinc-500'
                            }`}
                        >
                            <Link2 size={13} /> Carte Lien
                        </button>
                    </div>

                    <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
                        <X size={16} />
                    </button>
                </div>

                {err && (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
                        {err}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                    {tab === 'image' ? (
                        <>
                            <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] hover:border-zinc-500 cursor-pointer transition-colors">
                                <Upload size={20} className="text-zinc-500" />
                                <span className="text-xs font-mono font-bold text-zinc-800 dark:text-zinc-200">
                                    {busy ? 'Compression...' : 'Importer une image (PNG, JPG, WebP)'}
                                </span>
                                <span className="text-[10px] font-mono text-zinc-500">
                                    Astuce : Ctrl+V ou glisser-déposer fonctionne aussi directement sur la toile
                                </span>
                                <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} disabled={busy} />
                            </label>

                            <div className="text-center text-[10px] font-mono text-zinc-400 uppercase">ou URL directe</div>

                            <input
                                type="text"
                                value={imageUrl}
                                onChange={(e) => setImageUrl(e.target.value)}
                                placeholder="https://.../image.png"
                                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                            <input
                                type="text"
                                value={imageCaption}
                                onChange={(e) => setImageCaption(e.target.value)}
                                placeholder="Légende (optionnel)"
                                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                        </>
                    ) : (
                        <>
                            <input
                                type="text"
                                autoFocus
                                value={linkUrl}
                                onChange={(e) => setLinkUrl(e.target.value)}
                                placeholder="https://exemple.com/ressource *"
                                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs font-mono text-zinc-900 dark:text-white outline-none"
                            />
                            <input
                                type="text"
                                value={linkTitle}
                                onChange={(e) => setLinkTitle(e.target.value)}
                                placeholder="Titre affiché (optionnel)"
                                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                            <input
                                type="text"
                                value={linkNote}
                                onChange={(e) => setLinkNote(e.target.value)}
                                placeholder="Description rapide..."
                                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white outline-none"
                            />
                        </>
                    )}

                    <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-mono font-bold hover:opacity-90 disabled:opacity-40"
                    >
                        {tab === 'image' ? 'Placer l’image' : 'Créer la Carte Lien'}
                    </button>
                </form>
            </div>
        </div>
    );
}
