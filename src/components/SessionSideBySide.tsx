import React, { useEffect, useState } from 'react';
import { ArrowLeft, Activity, Calendar, Clock, Target, Hash } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';

interface SessionSideBySideProps {
    sessionIds: string[];
    onBack: () => void;
}

interface EnrichedSession {
    id: string;
    date: string;
    type: string;
    hit_count: number;
    mlm_fw_version?: string;
    pro2_fw_version?: string;
    pro3_fw_version?: string;
    // Stats
    avgExitSpeed?: number;
    avgCarry?: number;
    avgLaunch?: number;
}

export const SessionSideBySide: React.FC<SessionSideBySideProps> = ({ sessionIds, onBack }) => {
    const [sessions, setSessions] = useState<EnrichedSession[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            if (sessionIds.length < 2) return;
            setLoading(true);

            try {
                let sortedSessions: any[] = [];
                let enriched: EnrichedSession[] = [];

                if (!isSupabaseConfigured) {
                    // Local Storage Fallback
                    const localSessions = JSON.parse(localStorage.getItem('rap_sessions') || '[]');
                    const localHits = JSON.parse(localStorage.getItem('rap_hits') || '[]');

                    sortedSessions = localSessions
                        .filter((s: any) => sessionIds.includes(s.id))
                        .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

                    enriched = sortedSessions.map((s) => {
                        const hits = localHits.filter((h: any) => h.session_id === s.id);

                        const calculated: EnrichedSession = {
                            id: s.id,
                            date: s.date,
                            type: s.type,
                            hit_count: hits.filter((h: any) => h.device_type === 'MLM_DS').length,
                            mlm_fw_version: s.mlm_fw,
                            pro2_fw_version: s.pro2_fw,
                            pro3_fw_version: s.pro3_fw,
                        };

                        if (hits.length > 0) {
                            const speeds = hits.map((h: any) => h.exit_velocity_mph || 0).filter((v: number) => v > 0);
                            const carries = hits.map((h: any) => h.distance_ft || 0).filter((v: number) => v > 0);
                            const angles = hits.map((h: any) => h.launch_angle_deg || 0);

                            calculated.avgExitSpeed = speeds.length ? speeds.reduce((a: number, b: number) => a + b, 0) / speeds.length : 0;
                            calculated.avgCarry = carries.length ? carries.reduce((a: number, b: number) => a + b, 0) / carries.length : 0;
                            calculated.avgLaunch = angles.length ? angles.reduce((a: number, b: number) => a + b, 0) / angles.length : 0;
                        }
                        return calculated;
                    });

                } else {
                    // Supabase Fetch
                    const { data: sessionsData, error } = await supabase
                        .from('sessions')
                        .select('*')
                        .in('id', sessionIds);

                    if (error) throw error;
                    if (!sessionsData) return;

                    sortedSessions = sessionsData.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

                    enriched = await Promise.all(sortedSessions.map(async (s) => {
                        const { data: hits } = await supabase
                            .from('hits')
                            .select('*')
                            .eq('session_id', s.id);

                        const calculated: EnrichedSession = {
                            id: s.id,
                            date: s.created_at,
                            type: s.session_type,
                            hit_count: s.hit_count,
                            mlm_fw_version: s.mlm_fw_version,
                            pro2_fw_version: s.pro2_fw_version,
                            pro3_fw_version: s.pro3_fw_version,
                        };

                        if (hits && hits.length > 0) {
                            const speeds = hits.map(h => h.exit_speed || 0).filter(v => v > 0);
                            const carries = hits.map(h => h.total_distance || 0).filter(v => v > 0);
                            const angles = hits.map(h => h.launch_angle || 0);

                            calculated.avgExitSpeed = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
                            calculated.avgCarry = carries.length ? carries.reduce((a, b) => a + b, 0) / carries.length : 0;
                            calculated.avgLaunch = angles.length ? angles.reduce((a, b) => a + b, 0) / angles.length : 0;
                        }
                        return calculated;
                    }));
                }
                setSessions(enriched);
            } catch (err) {
                console.error("Error comparing sessions:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [sessionIds]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-full gap-4">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-bold text-primary tracking-widest animate-pulse">ANALYZING SESSION DATA...</span>
            </div>
        )
    }

    if (sessions.length < 2) return null;

    return (
        <div className="flex flex-col h-full bg-[#0a0a0a] animate-in fade-in zoom-in-95 duration-300">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-white/5 bg-black/40 backdrop-blur-md">
                <div className="flex items-center gap-4">
                    <button onClick={onBack} className="p-3 hover:bg-white/10 rounded-xl transition-all text-white/60 hover:text-white hover:scale-105 active:scale-95">
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h2 className="text-2xl font-black tracking-tighter text-white uppercase italic leading-none">
                            SESSION <span className="text-primary">COMPARISON</span>
                        </h2>
                        <span className="text-[10px] font-bold text-white/40 tracking-[0.2em] uppercase">PERFORMANCE BENCHMARK</span>
                    </div>
                </div>
            </div>

            {/* Content Grid */}
            <div className="flex-1 grid grid-cols-2 divide-x divide-white/5 relative bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent">

                {/* VS Badge */}
                <div className="absolute left-1/2 top-12 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none">
                    <div className="w-16 h-16 rounded-full bg-[#0a0a0a] border-2 border-white/10 flex items-center justify-center shadow-[0_0_50px_rgba(34,211,238,0.2)]">
                        <span className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-br from-white to-white/20 italic pr-1">VS</span>
                    </div>
                </div>

                {sessions.map((s, idx) => {
                    const isLeft = idx === 0;
                    const otherSession = sessions[idx === 0 ? 1 : 0];
                    const theme = isLeft ? 'primary' : 'amber';
                    const glowClass = isLeft ? 'shadow-[0_0_30px_rgba(34,211,238,0.1)]' : 'shadow-[0_0_30px_rgba(251,191,36,0.1)]';
                    const textClass = isLeft ? 'text-primary' : 'text-amber';

                    return (
                        <div key={s.id} className="p-8 lg:p-12 flex flex-col gap-8 overflow-y-auto custom-scrollbar relative">
                            {/* Session Header Card */}
                            <div className={`
                                p-6 rounded-3xl bg-white/5 border border-white/5 backdrop-blur-xl relative overflow-hidden group
                                transition-all hover:bg-white/10 hover:border-white/10 ${glowClass}
                            `}>
                                <div className={`absolute top-0 inset-x-0 h-1 bg-${theme} opacity-50`} />

                                <div className="flex flex-col gap-4 relative z-10">
                                    <div className="flex items-center justify-between">
                                        <div className={`px-3 py-1 rounded-full bg-${theme}/10 border border-${theme}/20 flex items-center gap-2`}>
                                            <div className={`w-2 h-2 rounded-full bg-${theme}`} />
                                            <span className={`text-[10px] font-black tracking-widest ${textClass} uppercase`}>SESSION {isLeft ? 'A' : 'B'}</span>
                                        </div>
                                        <span className="text-[10px] font-black text-white/30 tracking-wider mono">{s.type.replace('_', ' ')}</span>
                                    </div>

                                    <div>
                                        <div className="text-4xl lg:text-5xl font-black text-white tracking-tighter mb-2">
                                            {new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                        </div>
                                        <div className="flex items-center gap-4 text-xs font-bold text-white/40 uppercase tracking-wider">
                                            <span className="flex items-center gap-1.5"><Calendar size={12} /> {new Date(s.date).getFullYear()}</span>
                                            <span className="w-px h-3 bg-white/10" />
                                            <span className="flex items-center gap-1.5"><Clock size={12} /> {new Date(s.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Stats Grid */}
                            <div className="grid grid-cols-2 gap-4">
                                <StatCard
                                    label="TOTAL SHOTS"
                                    value={s.hit_count}
                                    icon={<Hash size={12} />}
                                />
                                <StatCard
                                    label="AVG SPEED"
                                    value={(s.avgExitSpeed?.toFixed(1) || '0.0')}
                                    suffix="mph"
                                    highlight={theme}
                                    delta={s.avgExitSpeed && otherSession.avgExitSpeed ? s.avgExitSpeed - otherSession.avgExitSpeed : 0}
                                    icon={<Activity size={12} />}
                                />
                                <StatCard
                                    label="AVG CARRY"
                                    value={(s.avgCarry?.toFixed(0) || '0')}
                                    suffix="ft"
                                    delta={s.avgCarry && otherSession.avgCarry ? s.avgCarry - otherSession.avgCarry : 0}
                                    icon={<Target size={12} />}
                                />
                                <StatCard
                                    label="AVG LAUNCH"
                                    value={(s.avgLaunch?.toFixed(1) || '0.0')}
                                    suffix="deg"
                                    delta={s.avgLaunch && otherSession.avgLaunch ? s.avgLaunch - otherSession.avgLaunch : 0}
                                    icon={<Activity size={12} className="rotate-45" />}
                                />
                            </div>

                            {/* System Configuration */}
                            <div className="mt-auto">
                                <div className="flex items-center gap-2 mb-4 opacity-50">
                                    <div className="w-1 h-3 bg-white rounded-full bg-gradient-to-b from-white to-transparent" />
                                    <h4 className="text-[10px] font-black tracking-[0.2em] text-white uppercase">System Configuration</h4>
                                </div>

                                <div className="space-y-2">
                                    <FwRow label="MLM DS" version={s.mlm_fw_version} />
                                    <FwRow label="PRO 2.0" version={s.pro2_fw_version} />
                                    <FwRow label="PRO 3.0" version={s.pro3_fw_version} />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// Sub-components
const StatCard = ({ label, value, suffix, highlight, delta, icon }: any) => {
    const isPositive = delta > 0;
    const isNegative = delta < 0;
    const deltaColor = isPositive ? 'text-emerald-400' : isNegative ? 'text-rose-400' : 'text-white/20';

    return (
        <div className={`
            p-5 rounded-2xl border transition-all duration-300 group
            ${highlight
                ? `bg-gradient-to-br from-${highlight}/5 to-transparent border-${highlight}/20 hover:border-${highlight}/40`
                : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10'
            }
        `}>
            <div className="flex justify-between items-start mb-2">
                <span className="text-[9px] font-black text-white/40 uppercase tracking-widest flex items-center gap-1.5">
                    {icon} {label}
                </span>
                {delta !== undefined && delta !== 0 && (
                    <span className={`text-[10px] font-mono font-bold ${deltaColor} px-1.5 py-0.5 rounded bg-black/40`}>
                        {isPositive ? '+' : ''}{delta.toFixed(1)}
                    </span>
                )}
            </div>
            <div className="flex items-baseline gap-1">
                <span className={`text-3xl font-black tracking-tighter text-white ${highlight ? 'glow-text-sm' : ''}`}>
                    {value}
                </span>
                {suffix && <span className="text-[10px] font-bold text-white/30 uppercase">{suffix}</span>}
            </div>
        </div>
    );
};

const FwRow = ({ label, version }: { label: string, version?: string }) => (
    <div className="flex items-center justify-between p-3 rounded-xl bg-black/20 border border-white/5">
        <span className="text-[10px] font-bold text-white/50 tracking-wider">{label}</span>
        <span className={`font-mono text-xs font-bold ${version ? 'text-white' : 'text-white/20'}`}>
            {version || '---'}
        </span>
    </div>
);
