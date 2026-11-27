// Machine Craft — explicit server address copy action.
'use strict';

const copyButton = document.querySelector('[data-copy-ip]');
const copyFeedback = document.querySelector('[data-copy-feedback]');

if (copyButton && copyFeedback) {
    copyButton.hidden = false;
    let resetTimer;
    copyButton.addEventListener('click', async () => {
        clearTimeout(resetTimer);
        copyButton.disabled = true;
        copyFeedback.textContent = '';
        try {
            await navigator.clipboard.writeText(copyButton.dataset.copyIp);
            copyButton.textContent = 'Copied!';
            copyFeedback.textContent = 'Server address copied to clipboard.';
        } catch (error) {
            copyButton.textContent = 'Copy';
            copyFeedback.textContent = 'Select the address to copy it manually.';
        } finally {
            copyButton.disabled = false;
            resetTimer = setTimeout(() => {
                copyButton.textContent = 'Copy';
                copyFeedback.textContent = '';
            }, 5000);
        }
    });
}
