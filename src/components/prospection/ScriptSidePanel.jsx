import { useState } from 'react';
import { X, Plus, Trash2, Edit3, RotateCcw, Check } from 'lucide-react';

export default function ScriptSidePanel({ script, onSaveScript, onClose }) {
    const [isEditing, setIsEditing] = useState(false);

    const updateSection = (idx, field, value) => {
        const next = script.map((s, i) => i === idx ? { ...s, [field]: value } : s);
        onSaveScript(next);
    };

    const addSection = () => {
        onSaveScript([...script, { title: 'Nouvelle section', body: '' }]);
    };

    const deleteSection = (idx) => {
        onSaveScript(script.filter((_, i) => i !== idx));
    };

    const resetDefault = () => {
        if (!window.confirm('Vider tout le script ?')) return;
        onSaveScript([]);
    };

    return (
        <aside className="w-80 lg:w-96 shrink-0 bg-white dark:bg-[#111113] border-l border-zinc-200 dark:border-zinc-800 flex flex-col h-full overflow-hidden">
            <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold uppercase text-zinc-900 dark:text-white">Script d'appel</h3>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setIsEditing(!isEditing)}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold border flex items-center gap-1 ${
                            isEditing ? 'bg-zinc-900 dark:bg-white text-white dark:text-black border-zinc-900 dark:border-white' : 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                    >
                        {isEditing ? <><Check size={11} /> Terminer</> : <><Edit3 size={11} /> Éditer</>}
                    </button>
                    <button type="button" onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
                        <X size={15} />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
                {script.length === 0 && (
                    <div className="bg-zinc-50 dark:bg-[#09090b] border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl p-5 text-center space-y-3">
                        <p className="text-zinc-500 font-mono text-[11px]">Script vierge.</p>
                        <button
                            type="button"
                            onClick={() => { setIsEditing(true); addSection(); }}
                            className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black font-mono font-bold text-[11px] inline-flex items-center gap-1.5"
                        >
                            <Plus size={12} /> Ajouter une section
                        </button>
                    </div>
                )}
                {script.map((sec, idx) => (
                    <div key={idx} className="bg-zinc-50 dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 space-y-2">
                        {isEditing ? (
                            <>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        key={`title-${idx}-${sec.title}`}
                                        type="text"
                                        defaultValue={sec.title}
                                        onBlur={(e) => updateSection(idx, 'title', e.target.value)}
                                        className="flex-1 px-2 py-1 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 font-bold text-zinc-900 dark:text-white outline-none"
                                    />
                                    <button type="button" onClick={() => deleteSection(idx)} className="p-1 text-zinc-500 hover:text-rose-500">
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                                <textarea
                                    key={`body-${idx}-${sec.body}`}
                                    defaultValue={sec.body}
                                    onBlur={(e) => updateSection(idx, 'body', e.target.value)}
                                    rows={5}
                                    className="w-full px-2 py-1.5 rounded bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 outline-none resize-y leading-relaxed"
                                />
                            </>
                        ) : (
                            <>
                                <h4 className="font-mono font-bold text-zinc-900 dark:text-white text-[11px] uppercase">{sec.title}</h4>
                                <p className="text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">{sec.body}</p>
                            </>
                        )}
                    </div>
                ))}

                {isEditing && (
                    <div className="flex items-center justify-between pt-2">
                        <button
                            type="button"
                            onClick={addSection}
                            className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-[11px] font-mono font-bold flex items-center gap-1"
                        >
                            <Plus size={12} /> Section
                        </button>
                        <button
                            type="button"
                            onClick={resetDefault}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white text-[11px] font-mono flex items-center gap-1"
                        >
                            <RotateCcw size={11} /> Défaut
                        </button>
                    </div>
                )}
            </div>
        </aside>
    );
}
