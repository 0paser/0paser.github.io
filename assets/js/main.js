// Machine Craft — homepage server address copy action.
'use strict';

const copyButton = document.querySelector('[data-copy-ip]');

if (copyButton) {
    copyButton.addEventListener('click', async () => {
        const ip = copyButton.dataset.copyIp;
        try {
            await navigator.clipboard.writeText(ip);
            alert('Server IP copied to clipboard: ' + ip);
        } catch (error) {
            alert('Unable to copy automatically. Server IP: ' + ip);
        }
    });
}
