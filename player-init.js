/**
 * WE Player Web - V4 (HLS Edition)
 * Adapté pour lire le direct via MediaMTX en HLS (m3u8)
 */

document.addEventListener('DOMContentLoaded', () => {
    const players = document.querySelectorAll('[data-player-hls]');

    players.forEach(container => {
        const dataId = container.getAttribute('data-id');
        const showWatermark = container.getAttribute('data-watermark') === 'true';

        const isDirect = (dataId === 'DIRECT-ST21');

        // --- CONFIGURATION VIA REVERSE PROXY APACHE ---
        const PATH_VOD = "/video-content";
        const PATH_LIVE_HLS = "/live-stream"; // Pointe vers le port 8888 de MediaMTX

        let posterUrl = isDirect
            ? 'direct-st21.png'
            : `${PATH_VOD}/${dataId}/${dataId}.png`;

        // Creation de l'element video
        container.innerHTML = `<video playsinline controls crossorigin="anonymous" poster="${posterUrl}"></video>`;
        const video = container.querySelector('video');

        // --- CONFIGURATION DYNAMIQUE DES CONTROLES ---
        const liveControls = ['play-large', 'play', 'mute', 'volume', 'pip', 'fullscreen'];
        const vodControls = ['play-large', 'play', 'progress', 'current-time', 'mute', 'volume', 'settings', 'pip', 'fullscreen'];

        const player = new Plyr(video, {
            controls: isDirect ? liveControls : vodControls,
            settings: isDirect ? [] : ['quality', 'speed'],
            ratio: '16:9'
        });

        const plyrContainer = container.querySelector('.plyr');

        // UI : Badge DIRECT
        if (isDirect) {
            const badge = document.createElement('div');
            badge.className = 'plyr__direct-badge';
            badge.innerHTML = 'DIRECT';
            plyrContainer.appendChild(badge);
        }

        // UI : Watermark
        if (showWatermark) {
            const wm = document.createElement('img');
            wm.src = 'logo.svg';
            wm.className = 'plyr__watermark';
            plyrContainer.appendChild(wm);
        }

        // --- LOGIQUE DE LECTURE (HLS pour VOD et DIRECT) ---
        
        // URL dynamique : index.m3u8 pour le live, dataId.m3u8 pour la VOD
        const streamUrl = isDirect 
            ? `${PATH_LIVE_HLS}/index.m3u8` 
            : `${PATH_VOD}/${dataId}/${dataId}.m3u8`;

        if (Hls.isSupported()) {
            const hls = new Hls({
                // Optimisation basse latence pour le direct
                lowLatencyMode: isDirect,
                backBufferLength: 60
            });
            
            hls.loadSource(streamUrl);
            hls.attachMedia(video);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                if (!isDirect) {
                    // Gestion de la qualite uniquement pour la VOD
                    const levels = hls.levels.map(l => l.height);
                    if (!levels.includes(0)) levels.unshift(0);

                    player.config.quality = {
                        default: 0,
                        options: levels,
                        forced: true,
                        onChange: (q) => {
                            hls.currentLevel = (q === 0) ? -1 : hls.levels.findIndex(l => l.height === q);
                        }
                    };
                }
                // Auto-play pour le direct
                if (isDirect) video.play().catch(() => console.log("Auto-play bloqué par le navigateur"));
            });

            // Gestion des erreurs HLS
            hls.on(Hls.Events.ERROR, (event, data) => {
                if (data.fatal) {
                    switch (data.type) {
                        case Hls.ErrorTypes.NETWORK_ERROR:
                            console.error("Erreur réseau HLS, tentative de relance...");
                            hls.startLoad();
                            break;
                        case Hls.ErrorTypes.MEDIA_ERROR:
                            console.error("Erreur média HLS, tentative de récupération...");
                            hls.recoverMediaError();
                            break;
                        default:
                            hls.destroy();
                            break;
                    }
                }
            });

        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            // Support natif (Safari / iOS)
            video.src = streamUrl;
        }
    });
});