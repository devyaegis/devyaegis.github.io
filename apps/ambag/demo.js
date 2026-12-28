// On a first visit, open the sample bill so there's something to split straight away.
if (localStorage.getItem('ambag.bills.v1') === null && !location.hash) document.querySelector('[data-do=sample]')?.click();
