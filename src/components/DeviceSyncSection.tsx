import React from 'react';
import type { ChangeEvent } from 'react';
import { Upload } from 'lucide-react';

interface DeviceSyncSectionProps {
    label: string; // e.g., "MLM DS"
    fwValue: string;
    onFwChange: (val: string) => void;
    onUpload: (e: ChangeEvent<HTMLInputElement>) => void;
    colorTheme: 'primary' | 'amber' | 'indigo';
}

export const DeviceSyncSection: React.FC<DeviceSyncSectionProps> = ({
    label,
    fwValue,
    onFwChange,
    onUpload,
    colorTheme,
}) => {
    // Map theme to specific color classes
    const themeClasses = {
        primary: {
            text: 'text-primary',
            bg: 'bg-primary',
            borderL: 'border-l-primary/40',
            strong: 'text-white',
            inputBorder: {},
        },
        amber: {
            text: 'text-amber',
            bg: 'bg-amber',
            borderL: 'border-l-amber/40',
            strong: 'text-white',
            inputBorder: { borderColor: 'var(--amber)' },
        },
        indigo: {
            text: 'text-indigo',
            bg: 'bg-indigo',
            borderL: 'border-l-indigo/40',
            strong: 'text-white',
            inputBorder: { borderColor: 'var(--indigo)' },
        },
    };

    const theme = themeClasses[colorTheme];

    return (
        <div className="flex flex-col gap-3">
            <div className="sidebar-title !mb-0">
                <div className={`w-2 h-2 rounded-full ${theme.bg || 'bg-white'} shadow-[0_0_8px_currentColor]`} style={{ color: `var(--${colorTheme})` }} />
                {label}
            </div>

            <div className="flex flex-col gap-2">
                <label className="btn-outline w-full justify-start gap-3 !py-2.5 !px-4 hover:bg-white/5 cursor-pointer group transition-all">
                    <div className="flex items-center justify-center opacity-60 group-hover:opacity-100 transition-opacity">
                        <Upload size={14} className={theme.text} />
                    </div>
                    <span className="text-[10px] font-bold tracking-widest" style={{ fontFamily: 'var(--font-heading)' }}>
                        SYNC DATA
                    </span>
                    <input type="file" accept=".csv" className="hidden" onChange={onUpload} />
                </label>

                <div className="input-box">
                    <label className="!mb-1.5 opacity-40" style={{ fontSize: '8px', letterSpacing: '0.2em' }}>
                        FW VERSION
                    </label>
                    <input
                        type="text"
                        placeholder="0.0"
                        value={fwValue}
                        onChange={(e) => onFwChange(e.target.value)}
                        className="input-dark mono w-full text-center !py-2 !text-xs"
                    />
                </div>
            </div>
        </div>
    );
};
