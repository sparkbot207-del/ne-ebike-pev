// Count page views only. Do not send click text, search terms or session IDs.
(() => {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
    const pixel = new Image();
    pixel.referrerPolicy = 'no-referrer';
    pixel.src = 'https://moltbot.tail8fde55.ts.net/analytics/api/t?t=pageview&p=' +
        encodeURIComponent(location.pathname) + '&_=' + Date.now();
})();
