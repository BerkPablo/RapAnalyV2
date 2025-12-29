import { supabase, isSupabaseConfigured } from './supabase';
import type { ShotData, SessionType } from '../types';

export const saveSession = async (
    sessionType: SessionType,
    mlmShots: ShotData[],
    pro2Shots: ShotData[],
    pro3Shots: ShotData[],
    mlmFw?: string,
    pro2Fw?: string,
    pro3Fw?: string
) => {
    if (!isSupabaseConfigured) {
        // Fallback to LocalStorage
        const sessionId = crypto.randomUUID();
        const session = {
            id: sessionId,
            type: sessionType,
            date: new Date().toISOString(),
            mlm_fw: mlmFw,
            pro2_fw: pro2Fw,
            pro3_fw: pro3Fw
        };

        const sessions = JSON.parse(localStorage.getItem('rap_sessions') || '[]');
        sessions.push(session);
        localStorage.setItem('rap_sessions', JSON.stringify(sessions));

        const hits = [
            ...mlmShots.map(s => ({ ...s, session_id: sessionId, device_type: 'MLM_DS', firmware_version: mlmFw })),
            ...pro2Shots.map(s => ({ ...s, session_id: sessionId, device_type: 'PRO_2_0', firmware_version: pro2Fw })),
            ...pro3Shots.map(s => ({ ...s, session_id: sessionId, device_type: 'PRO_3_0', firmware_version: pro3Fw })),
        ].map(h => ({
            session_id: h.session_id,
            device_type: h.device_type,
            hit_no: h.no,
            distance_ft: h.distance,
            exit_velocity_mph: h.exitVelocity,
            launch_angle_deg: h.launchAngle,
            direction_deg: h.exitDirection,
            firmware_version: h.firmware_version
        }));

        const allHits = JSON.parse(localStorage.getItem('rap_hits') || '[]');
        localStorage.setItem('rap_hits', JSON.stringify([...allHits, ...hits]));

        return session;
    }

    // 1. Create a session record
    const { data: session, error: sError } = await supabase
        .from('sessions')
        .insert([{
            type: sessionType,
            date: new Date().toISOString(),
            mlm_fw: mlmFw,
            pro2_fw: pro2Fw,
            pro3_fw: pro3Fw
        }])
        .select()
        .single();

    if (sError) throw sError;

    // 2. Prepare hits for insertion
    const allHits = [
        ...mlmShots.map(s => ({ ...s, session_id: session.id, device_type: 'MLM_DS', firmware_version: mlmFw })),
        ...pro2Shots.map(s => ({ ...s, session_id: session.id, device_type: 'PRO_2_0', firmware_version: pro2Fw })),
        ...pro3Shots.map(s => ({ ...s, session_id: session.id, device_type: 'PRO_3_0', firmware_version: pro3Fw })),
    ].map(h => ({
        session_id: h.session_id,
        device_type: h.device_type,
        hit_no: h.no,
        distance_ft: h.distance,
        exit_velocity_mph: h.exitVelocity,
        launch_angle_deg: h.launchAngle,
        direction_deg: h.exitDirection,
        firmware_version: h.firmware_version
    }));

    if (allHits.length === 0) return session;

    // 3. Insert hits
    const { error: hError } = await supabase
        .from('hits')
        .insert(allHits);

    if (hError) {
        console.error('Error inserting hits:', hError);
        throw hError;
    }

    return session;
};

export const getSessionHits = async (sessionId: string) => {
    if (!isSupabaseConfigured) {
        const allHits = JSON.parse(localStorage.getItem('rap_hits') || '[]');
        return allHits.filter((h: any) => h.session_id === sessionId);
    }

    const { data, error } = await supabase
        .from('hits')
        .select('*')
        .eq('session_id', sessionId)
        .order('hit_no', { ascending: true });

    if (error) {
        console.error('Error fetching session hits:', error);
        throw error;
    }

    return data;
};

export const getSessions = async () => {
    if (!isSupabaseConfigured) {
        const sessions = JSON.parse(localStorage.getItem('rap_sessions') || '[]');
        const hits = JSON.parse(localStorage.getItem('rap_hits') || '[]');
        return sessions.map((s: any) => ({
            ...s,
            // Count hits for only one device to reflect the session's actual shot count
            hit_count: hits.filter((h: any) => h.session_id === s.id && h.device_type === 'MLM_DS').length
        })).sort((a: any, b: any) =>
            new Date(b.date).getTime() - new Date(a.date).getTime()
        );
    }

    const { data, error } = await supabase
        .from('sessions')
        .select(`
            *,
            hits (
                device_type
            )
        `)
        .order('date', { ascending: false });

    if (error) throw error;

    return data.map((s: any) => ({
        ...s,
        // Count hits for only one device to reflect the session's actual shot count
        hit_count: s.hits ? s.hits.filter((h: any) => h.device_type === 'MLM_DS').length : 0
    }));
};

export const deleteSession = async (sessionId: string) => {
    if (!isSupabaseConfigured) {
        const sessions = JSON.parse(localStorage.getItem('rap_sessions') || '[]');
        const filteredSessions = sessions.filter((s: any) => s.id !== sessionId);
        localStorage.setItem('rap_sessions', JSON.stringify(filteredSessions));

        const hits = JSON.parse(localStorage.getItem('rap_hits') || '[]');
        const filteredHits = hits.filter((h: any) => h.session_id !== sessionId);
        localStorage.setItem('rap_hits', JSON.stringify(filteredHits));
        return;
    }

    // Delete hits first
    const { error: hError } = await supabase
        .from('hits')
        .delete()
        .eq('session_id', sessionId);

    if (hError) throw hError;

    // Delete session
    const { error: sError } = await supabase
        .from('sessions')
        .delete()
        .eq('id', sessionId);

    if (sError) throw sError;
};
