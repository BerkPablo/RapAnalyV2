import React, { useState, useMemo } from 'react';
import type { ShotData, DeviceType, SessionType } from './types';
import { parseShotCSV } from './utils/csvParser';
import { saveSession, getSessions, getSessionHits, deleteSession } from './utils/db';
import ManualEntry from './components/ManualEntry';
import { DeviceSyncSection } from './components/DeviceSyncSection';
import { Activity, Upload, Trash2, CheckCircle2, Save, Archive, Layers, Binary } from 'lucide-react';
import { isSupabaseConfigured } from './utils/supabase';
import { SessionSideBySide } from './components/SessionSideBySide';

const App: React.FC = () => {
  const [mlmShots, setMlmShots] = useState<ShotData[]>([]);
  const [pro2Shots, setPro2Shots] = useState<ShotData[]>([]);
  const [pro3Shots, setPro3Shots] = useState<ShotData[]>([]);
  const [mlmFw, setMlmFw] = useState('');
  const [pro2Fw, setPro2Fw] = useState('');
  const [pro3Fw, setPro3Fw] = useState('');
  const [sessionType, setSessionType] = useState<SessionType>('TEE');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [savedSessions, setSavedSessions] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [activeTab, setActiveTab] = useState<'compare' | 'history'>('compare');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);

  // Session Comparison State
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [isCompareMode, setIsCompareMode] = useState(false);

  // Toggle selection for comparison
  const handleSessionSelect = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation(); // Prevent opening the session

    if (selectedSessionIds.includes(sessionId)) {
      setSelectedSessionIds(prev => prev.filter(id => id !== sessionId));
    } else {
      if (selectedSessionIds.length < 2) {
        setSelectedSessionIds(prev => [...prev, sessionId]);
      } else {
        // Optional: Replace the first one or just block? 
        // Let's block for now as per "max 2" instruction, maybe show toast later.
        // Or better user experience: remove the first one and add new one (FIFO)
        setSelectedSessionIds(prev => [prev[1], sessionId]);
      }
    }
  };

  // Load session list on mount
  React.useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const data = await getSessions();
      setSavedSessions(data);
    } catch (err) {
      console.warn('Could not fetch sessions:', err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, device: DeviceType) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseShotCSV(file);
      if (device === 'MLM_DS') setMlmShots(parsed);
      if (device === 'PRO_2_0') setPro2Shots(parsed);
      if (device === 'PRO_3_0') setPro3Shots(parsed);
    } catch (error: any) {
      alert(error.message);
    }
  };

  const handleSaveToDb = async () => {
    if (mlmShots.length === 0 && pro2Shots.length === 0 && pro3Shots.length === 0) {
      alert('No data to save.');
      return;
    }
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await saveSession(sessionType, mlmShots, pro2Shots, pro3Shots, mlmFw, pro2Fw, pro3Fw);
      setSaveSuccess(true);
      fetchSessions(); // Refresh list
      // Auto-reset to new session after successful save
      setTimeout(() => {
        setSaveSuccess(false);
        resetToNew();
        setSessionType('TEE');
      }, 2000);
    } catch (error: any) {
      console.error('Detailed Save Error:', error);
      alert('Error saving to database: ' + (error.message || 'Unknown error. check console.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSessionClick = async (session: any) => {
    setIsLoadingHistory(true);
    setCurrentSessionId(session.id);
    setSessionType(session.type);
    setActiveTab('compare'); // Switch to compare tab when loading a session
    try {
      const hits = await getSessionHits(session.id);

      const mlm = hits.filter((h: any) => h.device_type === 'MLM_DS').map(formatHit);
      const pro2 = hits.filter((h: any) => h.device_type === 'PRO_2_0').map(formatHit);
      const pro3 = hits.filter((h: any) => h.device_type === 'PRO_3_0').map(formatHit);

      setMlmShots(mlm);
      setPro2Shots(pro2);
      setPro3Shots(pro3);
      setMlmFw(session.mlm_fw || '');
      setPro2Fw(session.pro2_fw || '');
      setPro3Fw(session.pro3_fw || '');
    } catch (err: any) {
      alert('Failed to load session hits: ' + err.message);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleLoadSession = (session: any) => {
    handleSessionClick(session);
  };

  const handleDeleteSession = async (sessionId: string | null) => {
    if (!sessionId) return;
    try {
      await deleteSession(sessionId);
      if (currentSessionId === sessionId) {
        resetToNew();
      }
      fetchSessions();
      setShowDeleteConfirm(null);
    } catch (err: any) {
      alert('Failed to delete session: ' + err.message);
    }
  };

  const formatHit = (h: any): ShotData => ({
    no: h.hit_no,
    distance: h.distance_ft,
    exitVelocity: h.exit_velocity_mph,
    launchAngle: h.launch_angle_deg,
    exitDirection: h.direction_deg,
    firmwareVersion: h.firmware_version
  });

  const resetToNew = () => {
    setCurrentSessionId(null);
    setMlmShots([]);
    setPro2Shots([]);
    setPro3Shots([]);
    setMlmFw('');
    setPro2Fw('');
    setPro3Fw('');
  };

  const addMlmShot = (shot: ShotData) => {
    setMlmShots(prev => [...prev.filter(s => s.no !== shot.no), shot].sort((a, b) => a.no - b.no));
  };

  const clearSession = () => {
    if (confirm('Clear all session data?')) {
      setMlmShots([]); setPro2Shots([]); setPro3Shots([]);
    }
  };

  const allShotNumbers = useMemo(() => {
    const nos = new Set<number>();
    mlmShots.forEach(s => nos.add(s.no));
    pro2Shots.forEach(s => nos.add(s.no));
    pro3Shots.forEach(s => nos.add(s.no));
    return Array.from(nos).sort((a, b) => b - a);
  }, [mlmShots, pro2Shots, pro3Shots]);

  const sessionAverages = useMemo(() => {
    const calc = (shots: ShotData[]) => {
      const validShots = shots.filter(s => s.distance > 0 && s.exitVelocity > 0);
      return {
        dist: validShots.length > 0 ? validShots.reduce((a, b) => a + b.distance, 0) / validShots.length : null,
        velo: validShots.length > 0 ? validShots.reduce((a, b) => a + b.exitVelocity, 0) / validShots.length : null,
        angle: validShots.length > 0 ? validShots.reduce((a, b) => a + b.launchAngle, 0) / validShots.length : null,
        dir: validShots.length > 0 ? validShots.reduce((a, b) => a + b.exitDirection, 0) / validShots.length : null,
        count: shots.length // Total count includes zeroes as requested
      };
    };
    return {
      mlm: calc(mlmShots),
      pro2: calc(pro2Shots),
      pro3: calc(pro3Shots)
    };
  }, [mlmShots, pro2Shots, pro3Shots]);


  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="flex items-center gap-4 mb-8 px-2">
          <div className="relative">
            <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(34,211,238,0.4)]">
              <Activity className="text-black" size={24} />
            </div>
            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-sidebar-card border-2 border-sidebar rounded-full flex items-center justify-center">
              <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
            </div>
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tighter leading-none text-white italic">
              RAP <span className="text-primary">ANALYZER</span>
            </h1>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="w-8 h-[2px] bg-primary/30" />
              <span className="text-[9px] font-black text-white/40 uppercase tracking-[0.2em]"></span>
            </div>
          </div>
        </div>

        <div className="control-stack mb-6">
          <button
            onClick={() => setActiveTab('compare')}
            className={`btn-outline ${activeTab === 'compare' ? 'active-tab' : ''}`}
          >
            <Activity size={16} />
            <span className="font-bold">COMPARE</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`btn-outline ${activeTab === 'history' ? 'active-tab' : ''}`}
          >
            <Archive size={16} />
            <span className="font-bold">HISTORY</span>
          </button>
        </div>

        <ManualEntry onAddShot={addMlmShot} />

        <div className="glass-card">
          <div className="sidebar-title">
            <Activity size={14} className="text-primary" />
            SESSION MODE
          </div>
          <div className="segmented-control">
            {(['TEE', 'SOFT_TOSS', 'OTHER'] as SessionType[]).map(type => (
              <button
                key={type}
                type="button"
                onClick={() => setSessionType(type)}
                className={`segment-btn ${sessionType === type ? 'active' : ''}`}
              >
                {type.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-card">
          <div className="sidebar-title">
            <Upload size={14} className="text-primary" />
            CSV UPLOAD
          </div>

          <div className="control-stack">
            <div className="sidebar-device-group">
              <DeviceSyncSection
                label="MLM DS"
                fwValue={mlmFw}
                onFwChange={setMlmFw}
                onUpload={(e) => handleFileUpload(e, 'MLM_DS')}
                colorTheme="primary"
              />
            </div>

            <div className="sidebar-device-group">
              <DeviceSyncSection
                label="PRO 2.0"
                fwValue={pro2Fw}
                onFwChange={setPro2Fw}
                onUpload={(e) => handleFileUpload(e, 'PRO_2_0')}
                colorTheme="amber"
              />
            </div>

            <div className="sidebar-device-group">
              <DeviceSyncSection
                label="PRO 3.0"
                fwValue={pro3Fw}
                onFwChange={setPro3Fw}
                onUpload={(e) => handleFileUpload(e, 'PRO_3_0')}
                colorTheme="indigo"
              />
            </div>
          </div>

          <div className="h-px bg-white/5 my-1" />

          <button
            onClick={handleSaveToDb}
            disabled={isSaving}
            className={`btn-primary w-full ${isSaving ? 'opacity-50 cursor-not-allowed' : ''} ${!isSupabaseConfigured ? 'border-amber-500/50' : ''}`}
          >
            {isSaving ? (
              <Activity size={14} className="animate-spin" />
            ) : saveSuccess ? (
              <CheckCircle2 size={14} className="text-green-400" />
            ) : (
              <Save size={14} />
            )}
            {saveSuccess
              ? (isSupabaseConfigured ? 'SAVED TO CLOUD' : 'SAVED TO LOCAL')
              : isSaving
                ? 'SAVING...'
                : 'SAVE COMPARISON RESULTS'}
          </button>

          {!isSupabaseConfigured && (
            <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex gap-3">
              <p className="text-[10px] text-amber-200/80 leading-relaxed">
                <strong className="text-amber-500 mr-1.5">LOCAL STORAGE ACTIVE:</strong>
                Database not configured. Changes will persist only on this device.
              </p>
            </div>
          )}
        </div>

        <div className="mt-auto control-stack">
          <button onClick={clearSession} className="btn-primary" style={{ background: 'rgba(239, 68, 68, 0.9)', boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)' }}>
            <Trash2 size={14} /> RESET DISCARD DATA
          </button>
        </div>
      </aside>

      {isCompareMode ? (
        <div className="flex-1 relative overflow-hidden flex flex-col">
          <SessionSideBySide
            sessionIds={selectedSessionIds}
            onBack={() => setIsCompareMode(false)}
          />
        </div>
      ) : (
        <main className="main-scroll relative">
          {isLoadingHistory && (
            <div className="absolute inset-x-0 top-0 h-1 bg-primary/20 overflow-hidden z-[100]">
              <div className="absolute inset-0 bg-primary" style={{ animation: 'shimmer 2s infinite' }} />
            </div>
          )}
          {activeTab === 'compare' ? (
            <div className="max-w-5xl mx-auto">
              {/* Section: Session Totals */}
              <div className="mb-12">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <Activity className="text-primary" size={24} />
                    <h2 className="section-header">Session Comparison</h2>
                  </div>
                  <div className="flex items-center gap-8 px-1">
                    <div className="flex items-center gap-3">
                      <span className="section-label !mb-0 text-white/30" style={{ fontSize: '10px', letterSpacing: '0.15em' }}>Mode:</span>
                      <span className="text-sm font-black text-primary tracking-wide leading-none" style={{ fontFamily: 'var(--font-heading)' }}>{sessionType.replace('_', ' ')}</span>
                    </div>
                    <div className="w-px h-3 bg-white/10" />
                    <div className="flex items-center gap-3">
                      <span className="section-label !mb-0 text-white/30" style={{ fontSize: '10px', letterSpacing: '0.15em' }}>Date:</span>
                      <span className="text-sm font-bold text-text-muted leading-none" style={{ fontFamily: 'var(--font-heading)' }}>{new Date().toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                {/* Explicit Spacer */}
                <div style={{ height: '30px' }} aria-hidden="true" />


                <div className="session-avg-panel">
                  <table className="avg-table">
                    <thead>
                      <tr>
                        <th className="text-primary/70">Device</th>
                        <th className="text-primary/70">Distance (Avg)</th>
                        <th className="text-primary/70">Exit Velo (Avg)</th>
                        <th className="text-primary/70">Launch Angle (Avg)</th>
                        <th className="text-primary/70">Exit Dir (Avg)</th>
                        <th className="text-primary/70">FW Version</th>
                        <th className="text-primary/70">Shots Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { id: 'MLMDS', data: sessionAverages.mlm, fw: mlmFw, badge: 'badge-mlm' },
                        { id: 'PRO 2.0', data: sessionAverages.pro2, fw: pro2Fw, badge: 'badge-pro2', base: sessionAverages.mlm },
                        { id: 'PRO 3.0', data: sessionAverages.pro3, fw: pro3Fw, badge: 'badge-pro3', base: sessionAverages.mlm },
                      ].map(row => (
                        <tr key={row.id}>
                          <td><span className={`device-badge ${row.badge}`}>{row.id}</span></td>
                          <td>
                            <span className="avg-val mono">{row.data?.dist?.toFixed(1) || '—'}</span>
                            {row.base && row.data && row.data.dist !== null && row.base.dist !== null && (
                              <span className={`avg-diff mono ${(row.data.dist - row.base.dist) > 0 ? 'text-amber' : 'text-indigo'}`}>
                                ({(row.data.dist - row.base.dist) > 0 ? '+' : ''}{(row.data.dist - row.base.dist).toFixed(1)})
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="avg-val mono">{row.data?.velo?.toFixed(1) || '—'}</span>
                            {row.base && row.data && row.data.velo !== null && row.base.velo !== null && (
                              <span className={`avg-diff mono ${(row.data.velo - row.base.velo) > 0 ? 'text-amber' : 'text-indigo'}`}>
                                ({(row.data.velo - row.base.velo) > 0 ? '+' : ''}{(row.data.velo - row.base.velo).toFixed(1)})
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="avg-val mono">{row.data?.angle?.toFixed(1) || '—'}</span>
                            {row.base && row.data && row.data.angle !== null && row.base.angle !== null && (
                              <span className={`avg-diff mono ${(row.data.angle - row.base.angle) > 0 ? 'text-amber' : 'text-indigo'}`}>
                                ({(row.data.angle - row.base.angle) > 0 ? '+' : ''}{(row.data.angle - row.base.angle).toFixed(1)})
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="avg-val mono">{row.data?.dir?.toFixed(1) || '—'}</span>
                            {row.base && row.data && row.data.dir !== null && row.base.dir !== null && (
                              <span className={`avg-diff mono ${(row.data.dir - row.base.dir) > 0 ? 'text-amber' : 'text-indigo'}`}>
                                ({(row.data.dir - row.base.dir) > 0 ? '+' : ''}{(row.data.dir - row.base.dir).toFixed(1)})
                              </span>
                            )}
                          </td>
                          <td><span className="avg-val mono text-[10px] opacity-60">{row.fw ? `${row.fw}v Fw` : '—'}</span></td>
                          <td><span className="avg-val mono text-white/90">{row.data.count}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!sessionAverages.mlm && (
                    <div className="mt-4 p-4 bg-primary/5 border border-primary/10 rounded-xl text-center text-sm text-primary/80">
                      Note: Add MLM DS data to see average deviations.
                    </div>
                  )}
                </div>
              </div>

              {/* Section: Shot by Shot */}
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <Layers className="text-primary" size={24} />
                  <h2 className="section-header">Shot Analysis</h2>
                </div>
              </div>

              {allShotNumbers.map(no => {
                const mlm = mlmShots.find(s => s.no === no);
                const pro2 = pro2Shots.find(s => s.no === no);
                const pro3 = pro3Shots.find(s => s.no === no);

                return (
                  <div key={no} className="shot-card animate-entry">
                    <div className="shot-card-header">
                      <div className="flex items-center gap-3">
                        <Binary size={14} className="text-primary/60" />
                        <span className="shot-number">SHOT #{no}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {[
                          { id: 'MLM', exists: !!mlm, color: 'text-primary', label: 'MLMDS', key: 'mlm' },
                          { id: 'PRO 2', exists: !!pro2, color: 'text-amber', label: 'PRO 2.0', key: 'pro2' },
                          { id: 'PRO 3', exists: !!pro3, color: 'text-indigo', label: 'PRO 3.0', key: 'pro3' },
                        ].map(st => (
                          <div key={st.id} className={`status-badge ${st.key} ${st.exists ? 'exists' : ''}`}>
                            <div className={`status-dot ${st.exists ? st.color : ''}`} />
                            <span className="status-device">{st.label}</span>
                            <span className={`status-tag ${st.exists ? st.key : 'none'}`}>
                              {st.exists ? 'SYNC' : 'NO DATA'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="shot-card-content">
                      <table className="shot-table">
                        <thead>
                          <tr>
                            <th>Device</th>
                            <th>Distance</th>
                            <th>Velo</th>
                            <th>Angle</th>
                            <th>Dir</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            { id: 'MLM', data: mlm, badge: 'badge-mlm' },
                            { id: 'PRO 2', data: pro2, badge: 'badge-pro2', base: mlm },
                            { id: 'PRO 3', data: pro3, badge: 'badge-pro3', base: mlm },
                          ].map(row => (
                            <tr key={row.id}>
                              <td><span className={`device-badge ${row.badge} mini`}>{row.id}</span></td>
                              <td>
                                <span className={`shot-val mono ${!row.data ? 'dim' : ''}`}>
                                  {row.data?.distance.toFixed(1) || '—'}
                                </span>
                                {row.base && row.data && (
                                  <span className={`shot-delta mono ${(row.data.distance - row.base.distance) > 0 ? 'plus' : (row.data.distance - row.base.distance) < 0 ? 'minus' : 'zero'}`}>
                                    {(row.data.distance - row.base.distance) > 0 ? '+' : ''}{(row.data.distance - row.base.distance).toFixed(1)}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className={`shot-val mono ${!row.data ? 'dim' : ''}`}>
                                  {row.data?.exitVelocity.toFixed(1) || '—'}
                                </span>
                                {row.base && row.data && (
                                  <span className={`shot-delta mono ${(row.data.exitVelocity - row.base.exitVelocity) > 0 ? 'plus' : (row.data.exitVelocity - row.base.exitVelocity) < 0 ? 'minus' : 'zero'}`}>
                                    {(row.data.exitVelocity - row.base.exitVelocity) > 0 ? '+' : ''}{(row.data.exitVelocity - row.base.exitVelocity).toFixed(1)}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className={`shot-val mono ${!row.data ? 'dim' : ''}`}>
                                  {row.data?.launchAngle.toFixed(1) || '—'}
                                </span>
                                {row.base && row.data && (
                                  <span className={`shot-delta mono ${(row.data.launchAngle - row.base.launchAngle) > 0 ? 'plus' : (row.data.launchAngle - row.base.launchAngle) < 0 ? 'minus' : 'zero'}`}>
                                    {(row.data.launchAngle - row.base.launchAngle) > 0 ? '+' : ''}{(row.data.launchAngle - row.base.launchAngle).toFixed(1)}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className={`shot-val mono ${!row.data ? 'dim' : ''}`}>
                                  {row.data?.exitDirection.toFixed(1) || '—'}
                                </span>
                                {row.base && row.data && (
                                  <span className={`shot-delta mono ${(row.data.exitDirection - row.base.exitDirection) > 0 ? 'plus' : (row.data.exitDirection - row.base.exitDirection) < 0 ? 'minus' : 'zero'}`}>
                                    {(row.data.exitDirection - row.base.exitDirection) > 0 ? '+' : ''}{(row.data.exitDirection - row.base.exitDirection).toFixed(1)}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}

              {allShotNumbers.length === 0 && (
                <div className="h-[400px] flex flex-col items-center justify-center text-text-dim border-2 border-dashed border-border rounded-3xl">
                  <Binary size={48} className="opacity-10 mb-4" />
                  <p className="font-medium">Please enter data or load samples to start comparing.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="max-w-5xl mx-auto">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <Archive className="text-primary" size={54} />
                  <h2 className="section-header">Session History</h2>
                </div>
                <div className="bg-white/5 px-4 py-2 rounded-xl border border-white/5 backdrop-blur-md mb-8">
                  <span className="text-xs font-bold text-text-dim uppercase tracking-wider">{savedSessions.length} SESSIONS SAVED</span>
                </div>
              </div>

              <div className="history-list">
                {savedSessions.map((s) => {
                  const isSelected = selectedSessionIds.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      onClick={() => handleSessionClick(s)}
                      className={`history-item ${currentSessionId === s.id ? 'active' : ''} ${isSelected ? '!bg-primary/10' : ''}`}
                    >
                      <div className="flex items-center gap-4 w-full">
                        {/* Selection Checkbox */}
                        <div
                          onClick={(e) => handleSessionSelect(e, s.id)}
                          className={`flex-shrink-0 w-5 h-5 rounded border flex items-center justify-center transition-all
                            ${isSelected
                              ? 'bg-primary border-primary shadow-[0_0_15px_rgba(34,211,238,0.4)]'
                              : 'border-white/20 hover:border-white bg-transparent'
                            }
                          `}
                        >
                          {isSelected && <CheckCircle2 size={12} className="text-black" strokeWidth={3} />}
                        </div>

                        {/* Text Content */}
                        <div className="flex-1 min-w-0">
                          <div className="history-type">
                            {s.type.replace('_', ' ')}
                            <span className="shot-badge ml-auto">
                              {s.hit_count} SHOTS
                            </span>
                          </div>
                          <div className="history-meta mt-3 flex items-center flex-wrap gap-2">
                            <div className="history-date text-white/30 text-[9px]">
                              {new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                              {' · '}
                              {new Date(s.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <div className="flex items-center gap-3 ml-auto">
                              {s.mlm_fw && <span className="fw-pill mlm">MLMDS: {s.mlm_fw}v Fw</span>}
                              {s.pro2_fw && <span className="fw-pill pro2">PRO2: {s.pro2_fw}v Fw</span>}
                              {s.pro3_fw && <span className="fw-pill pro3">PRO3: {s.pro3_fw}v Fw</span>}
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 ml-4" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleLoadSession(s); }}
                            className="btn-mini-action"
                            style={{ minWidth: '80px' }}
                          >
                            {currentSessionId === s.id ? 'LOADED' : 'LOAD'}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(s.id); }}
                            className="flex items-center justify-center"
                            style={{
                              background: 'rgba(239, 68, 68, 0.1)',
                              color: '#ef4444',
                              border: 'none',
                              padding: '8px',
                              borderRadius: '10px',
                              cursor: 'pointer',
                              transition: 'all 0.2s'
                            }}
                            title="Delete Session"
                          >
                            <Trash2 size={16} strokeWidth={2.5} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Compare Button Floating Action */}
              {selectedSessionIds.length === 2 && (
                <div className="sticky bottom-4 left-0 right-0 p-2 animate-in slide-in-from-bottom-4 fade-in z-20">
                  <button
                    onClick={() => setIsCompareMode(true)}
                    className="btn-primary w-full py-3 shadow-[0_0_30px_rgba(34,211,238,0.4)] flex items-center justify-center gap-2 font-black tracking-wider text-xs"
                  >
                    <Layers size={14} />
                    COMPARE SESSIONS ({selectedSessionIds.length})
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      )}
      {
        showDeleteConfirm && (
          <div className="modal-overlay" onClick={() => setShowDeleteConfirm(null)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-6">
                  <Trash2 size={32} className="text-red-500" />
                </div>
                <h3 className="text-2xl font-black text-white mb-3 italic tracking-tight">DELETE SESSION?</h3>
                <p className="text-sm text-white/50 mb-8 leading-relaxed">This action cannot be undone. All shot data for this session will be permanently removed.</p>

                <div className="flex gap-4 w-full">
                  <button
                    onClick={() => setShowDeleteConfirm(null)}
                    className="btn-ghost flex-1 py-3 px-4 rounded-xl text-xs font-bold"
                  >
                    CANCEL
                  </button>
                  <button
                    onClick={() => handleDeleteSession(showDeleteConfirm)}
                    className="btn-danger flex-1 py-3 px-4 rounded-xl text-xs font-black"
                  >
                    DELETE
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }
    </div >
  );
};

export default App;
