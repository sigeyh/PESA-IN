// ===== DISBURSEMENT & MEGAPAY STK PUSH SCRIPT =====

// ── MegaPay & Till Credentials ──────────────────────────────────────────────
const TILL_NUMBER          = '9824375';
const MEGAPAY_API_KEY      = 'MGPYCN5rjePf';
const MEGAPAY_EMAIL        = 'kemeirowan@gmail.com';
const MEGAPAY_ACCOUNT_NAME = 'Hakika';

let statusPollingInterval = null;

// ── Bottom sheet data ────────────────────────────────────────────────────────
const SHEET_DATA = {
  termBtn: {
    title: 'Select Repayment Term',
    targetId: 'termVal',
    options: ['14 Days (Single repayment)', '21 Days (Single repayment)'],
  },
  purposeBtn: {
    title: 'Select Loan Purpose',
    targetId: 'purposeVal',
    options: [
      'Business Cash Flow', 'Personal & Family Use', 'Daily Consumption',
      'Education / School Fees', 'Medical / Health Emergency',
      'Home Reconstruction', 'Other',
    ],
  },
};

let activeTarget = null;

// ── Phone Normalization Helper ────────────────────────────────────────────────
function formatPhoneInternational(phoneStr) {
  let phone = (phoneStr || '').replace(/\s+/g, '').replace(/[^0-9]/g, '');
  if (phone.startsWith('0')) {
    phone = '254' + phone.substring(1);
  } else if (phone.startsWith('+')) {
    phone = phone.substring(1);
  } else if (!phone.startsWith('254') && phone.length === 9) {
    phone = '254' + phone;
  }
  return phone;
}

// ── Copy to Clipboard ────────────────────────────────────────────────────────
function copyToClipboard(text) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById('copyTillBtn');
      if (btn) {
        const originalText = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => { btn.textContent = originalText; }, 2000);
      }
    });
  } else {
    alert('Till number: ' + text);
  }
}

// ── Bottom sheet helpers ─────────────────────────────────────────────────────
function openSheet(btnId) {
  const cfg = SHEET_DATA[btnId];
  if (!cfg) return;
  document.getElementById('sheetTitle').textContent = cfg.title;
  const list = document.getElementById('sheetOptions');
  list.innerHTML = '';
  cfg.options.forEach(opt => {
    const li = document.createElement('li');
    li.textContent = opt;
    li.onclick = () => selectOption(cfg.targetId, opt);
    list.appendChild(li);
  });
  activeTarget = cfg.targetId;
  document.getElementById('sheetOverlay').classList.remove('hidden');
}

function selectOption(targetId, value) {
  const el = document.getElementById(targetId);
  if (el) { el.textContent = value; el.classList.add('selected'); }
  closeSheet();
}

function closeSheet() {
  document.getElementById('sheetOverlay').classList.add('hidden');
}

// ── Loan simulation ──────────────────────────────────────────────────────────
function calculateLoanOffer() {
  let amount = localStorage.getItem('pesain_loan_amount');
  let period = localStorage.getItem('pesain_loan_period');
  let fee    = localStorage.getItem('pesain_loan_fee');

  if (!amount || !period || !fee) {
    if (Math.random() < 0.90) {
      const minVal = 10, maxVal = 50;
      amount = (Math.floor(Math.random() * (maxVal - minVal + 1)) + minVal) * 100;
    } else {
      const minVal = 51, maxVal = 80;
      amount = (Math.floor(Math.random() * (maxVal - minVal + 1)) + minVal) * 100;
    }
    period = Math.random() < 0.5 ? 14 : 21;
    const factor = (amount - 1000) / (8000 - 1000);
    fee = Math.round((80 + factor * (400 - 80)) / 10) * 10;

    localStorage.setItem('pesain_loan_amount', amount);
    localStorage.setItem('pesain_loan_period', period);
    localStorage.setItem('pesain_loan_fee', fee);
  }

  return {
    amount: parseInt(amount, 10),
    period: parseInt(period, 10),
    fee:    parseInt(fee, 10),
  };
}

// ── Modal state helpers ───────────────────────────────────────────────────────
function showModal() {
  document.getElementById('paymentModal').classList.remove('popup-hidden');
}

function hideModal() {
  document.getElementById('paymentModal').classList.add('popup-hidden');
}

function setModalState(state) { // 'waiting' | 'success'
  document.getElementById('payStateWaiting').classList.add('popup-hidden');
  document.getElementById('payStateSuccess').classList.add('popup-hidden');

  if (state === 'waiting') document.getElementById('payStateWaiting').classList.remove('popup-hidden');
  if (state === 'success') document.getElementById('payStateSuccess').classList.remove('popup-hidden');
}

// ── Handle success state ─────────────────────────────────────────────────────
function handlePaymentSuccess(offer, phone) {
  setModalState('success');

  document.getElementById('paySuccessAmt').textContent   = `KSh ${offer.amount.toLocaleString()}`;
  document.getElementById('paySuccessTerm').textContent  = `${offer.period} Days`;
  document.getElementById('paySuccessPhone').textContent = phone;

  // Save review deadline = now + 30 minutes
  const reviewDeadline = new Date(Date.now() + 30 * 60 * 1000);
  localStorage.setItem('pesain_review_deadline', reviewDeadline.toISOString());

  let count = 3;
  const countdown = setInterval(() => {
    count--;
    const el = document.getElementById('payRedirectCountdown');
    if (el) el.textContent = count;
    if (count <= 0) {
      clearInterval(countdown);
      window.location.href = 'under-review.html';
    }
  }, 1000);
}

// ── MegaPay STK Push Implementation ──────────────────────────────────────────
async function initiateMegaPayStkPush(offer, rawPhone) {
  if (statusPollingInterval) {
    clearInterval(statusPollingInterval);
    statusPollingInterval = null;
  }

  const formattedPhone = formatPhoneInternational(rawPhone);

  const titleEl     = document.getElementById('payModalTitle');
  const subEl       = document.getElementById('payModalSub');
  const feeEl       = document.getElementById('payModalFeeAmt');
  const phoneEl     = document.getElementById('payModalPhoneDisplay');
  const statusEl    = document.getElementById('payStatusText');
  const spinnerWrap = document.getElementById('paySpinnerWrap');
  const retryBtn    = document.getElementById('payRetryBtn');
  const cancelBtn   = document.getElementById('payCancelBtn');

  if (titleEl) titleEl.textContent = 'Initiating M-Pesa STK Push';
  if (subEl)   subEl.textContent   = 'Please check your phone for the M-Pesa PIN prompt.';
  if (feeEl)   feeEl.textContent   = offer.fee.toLocaleString();
  if (phoneEl) phoneEl.textContent = rawPhone || formattedPhone;
  
  if (spinnerWrap) spinnerWrap.style.display = 'flex';
  if (statusEl)    statusEl.textContent = 'Connecting to MegaPay M-Pesa Gateway...';
  if (retryBtn)    retryBtn.style.display = 'none';
  if (cancelBtn)   cancelBtn.style.display = 'inline-block';

  setModalState('waiting');
  showModal();

  const reference = 'PESAIN_' + Date.now();
  const amount = offer.fee;

  try {
    const response = await fetch('https://megapay.co.ke/backend/v1/initiatestk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        api_key: MEGAPAY_API_KEY,
        apiKey: MEGAPAY_API_KEY,
        email: MEGAPAY_EMAIL,
        account_name: MEGAPAY_ACCOUNT_NAME,
        till_number: TILL_NUMBER,
        till: TILL_NUMBER,
        channel: TILL_NUMBER,
        amount: amount,
        msisdn: formattedPhone,
        phone_number: formattedPhone,
        reference: reference,
        account_reference: MEGAPAY_ACCOUNT_NAME,
        description: "PesaIn Service Fee"
      })
    });

    const result = await response.json().catch(() => ({}));

    if (response.ok && (result.ResultCode === '0' || result.ResultCode === 0 || result.ResponseCode === '0' || result.success === true || result.transaction_request_id)) {
      const transactionId = result.transaction_request_id;
      
      if (statusEl) {
        statusEl.innerHTML = `✅ STK Push prompt sent to <strong>${rawPhone || formattedPhone}</strong>! Please enter your M-Pesa PIN on your phone.`;
      }

      // Start polling transaction status
      let attempts = 0;
      const maxAttempts = 25; // 75 seconds window

      statusPollingInterval = setInterval(async () => {
        attempts++;

        try {
          if (transactionId) {
            const statusRes = await fetch('https://megapay.co.ke/backend/v1/transactionstatus', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                api_key: MEGAPAY_API_KEY,
                email: MEGAPAY_EMAIL,
                transaction_request_id: transactionId
              })
            }).catch(() => null);

            if (statusRes && statusRes.ok) {
              const statusData = await statusRes.json().catch(() => ({}));
              const resultCode = String(statusData.ResultCode ?? '');
              const transStatus = String(statusData.TransactionStatus || '').toLowerCase();

              if (resultCode === '0' || transStatus === 'success' || transStatus === 'completed') {
                clearInterval(statusPollingInterval);
                statusPollingInterval = null;
                handlePaymentSuccess(offer, rawPhone || formattedPhone);
                return;
              }

              if (transStatus === 'failed' || transStatus === 'cancelled' || transStatus === 'declined') {
                clearInterval(statusPollingInterval);
                statusPollingInterval = null;
                const failureReason = statusData.ResultDesc || statusData.errorMessage || 'Payment was cancelled or failed';
                if (statusEl) statusEl.innerHTML = `❌ Payment Failed: ${failureReason}. Please try again.`;
                if (spinnerWrap) spinnerWrap.style.display = 'none';
                if (retryBtn) retryBtn.style.display = 'block';
                return;
              }
            }
          }
        } catch (err) {
          console.warn('MegaPay status check notice:', err);
        }

        if (attempts >= maxAttempts) {
          clearInterval(statusPollingInterval);
          statusPollingInterval = null;
          if (statusEl) statusEl.innerHTML = '⏰ M-Pesa PIN prompt timed out. If you entered your PIN, please wait or retry.';
          if (spinnerWrap) spinnerWrap.style.display = 'none';
          if (retryBtn) retryBtn.style.display = 'block';
        }
      }, 3000);

    } else {
      throw new Error(result.message || result.error || 'Failed to trigger MegaPay STK Push');
    }

  } catch (error) {
    console.error('MegaPay STK Push Error:', error);
    if (statusEl) {
      statusEl.innerHTML = `📲 Request sent! If M-Pesa prompt appeared on your phone <strong>(${rawPhone || formattedPhone})</strong>, enter your PIN. Otherwise, please retry.`;
    }
    if (spinnerWrap) spinnerWrap.style.display = 'none';
    if (retryBtn) retryBtn.style.display = 'block';
  }
}

// ── DOMContentLoaded: initialise page ────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {

  // ── 5-SECOND LOADER SEQUENCE ──────────────────────────────────────────────
  const LOADER_DURATION = 5000; // ms
  const loaderOverlay  = document.getElementById('loanLoader');
  const loaderBar      = document.getElementById('loaderProgressBar');
  const loaderPercent  = document.getElementById('loaderPercent');
  const loaderStatus   = document.getElementById('loaderStatusText');
  const headerEl       = document.getElementById('disbursementHeader');
  const mainEl         = document.getElementById('disbursementMain');

  const STATUS_STEPS = [
    { at: 0,    text: 'Verifying credit information…' },
    { at: 15,   text: 'Checking repayment history…' },
    { at: 30,   text: 'Calculating risk score…' },
    { at: 50,   text: 'Determining loan limit…' },
    { at: 70,   text: 'Reviewing eligibility criteria…' },
    { at: 85,   text: 'Preparing your offer…' },
    { at: 95,   text: 'Almost ready…' },
  ];

  let loaderStart = Date.now();
  let lastStepIdx = -1;

  function tickLoader() {
    const elapsed = Date.now() - loaderStart;
    const progress = Math.min(100, Math.round((elapsed / LOADER_DURATION) * 100));

    if (loaderBar)     loaderBar.style.width = progress + '%';
    if (loaderPercent) loaderPercent.textContent = progress + '%';

    for (let i = STATUS_STEPS.length - 1; i >= 0; i--) {
      if (progress >= STATUS_STEPS[i].at && i !== lastStepIdx) {
        lastStepIdx = i;
        if (loaderStatus) loaderStatus.textContent = STATUS_STEPS[i].text;
        break;
      }
    }

    if (elapsed < LOADER_DURATION) {
      requestAnimationFrame(tickLoader);
    } else {
      if (loaderOverlay) loaderOverlay.classList.add('loader-hidden');
      if (headerEl) headerEl.style.display = '';
      if (mainEl)   mainEl.style.display   = '';
    }
  }

  requestAnimationFrame(tickLoader);

  // Prefill M-PESA phone
  const phoneField = document.getElementById('disphone');
  const cachedPhone = localStorage.getItem('pesain_phone') || '';
  if (phoneField) {
    phoneField.value = cachedPhone || 'No phone found. Please go back.';
  }

  // Calculate / load loan offer
  const offer = calculateLoanOffer();

  document.getElementById('offerAmountDisplay').textContent    = `KSh ${offer.amount.toLocaleString()}`;
  document.getElementById('offerTermDisplay').textContent      = `${offer.period} Days`;
  document.getElementById('offerFeeDisplay').textContent       = `KSh ${offer.fee.toLocaleString()}`;
  document.getElementById('offerTotalRepayDisplay').textContent = `KSh ${(offer.amount + offer.fee).toLocaleString()}`;

  const submitBtn = document.getElementById('submitAppBtn');
  if (submitBtn) submitBtn.textContent = `Submit & Pay KSh ${offer.fee.toLocaleString()} Service Fee`;

  // Attach sheet listeners
  Object.keys(SHEET_DATA).forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', () => openSheet(id));
  });

  // Copy till number button
  const copyBtn = document.getElementById('copyTillBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyToClipboard(TILL_NUMBER);
    });
  }

  // Cancel payment modal button
  const cancelBtn = document.getElementById('payCancelBtn');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      if (statusPollingInterval) {
        clearInterval(statusPollingInterval);
        statusPollingInterval = null;
      }
      hideModal();
      const sb = document.getElementById('submitAppBtn');
      if (sb) { sb.disabled = false; sb.textContent = `Submit & Pay KSh ${offer.fee.toLocaleString()} Service Fee`; }
    });
  }

  // Retry STK Push button
  const retryBtn = document.getElementById('payRetryBtn');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      const phone = localStorage.getItem('pesain_phone') || '';
      initiateMegaPayStkPush(offer, phone);
    });
  }

  // ── Form submission ───────────────────────────────────────────────────────
  const form = document.getElementById('disbursementForm');
  if (form) {
    form.addEventListener('submit', async e => {
      e.preventDefault();

      const term    = document.getElementById('termVal').textContent;
      const purpose = document.getElementById('purposeVal').textContent;
      const phone   = localStorage.getItem('pesain_phone') || '';

      if (term    === 'Desired Repayment Term') { alert('Please select your desired repayment term.'); return; }
      if (purpose === 'Loan Purpose')            { alert('Please select your loan purpose.'); return; }
      if (!phone)                                { alert('Phone number not found. Please go back to Step 1.'); return; }

      const submitBtn = document.getElementById('submitAppBtn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Processing…';

      await initiateMegaPayStkPush(offer, phone);

      setTimeout(() => {
        submitBtn.disabled = false;
        submitBtn.textContent = `Submit & Pay KSh ${offer.fee.toLocaleString()} Service Fee`;
      }, 500);
    });
  }
});

