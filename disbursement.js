// ===== DISBURSEMENT & PAYHERO PAYMENT SCRIPT =====

// ── PayHero credentials ──────────────────────────────────────────────────────
const PAYHERO_AUTH   = 'Basic Rm1JTVZDSWxQOVBQdU5qWUNVZnY6aFBnem1YelJxMzd2ZGxRRElYVmJiZGFyOWZRR1BiMTVhMEdFZEV4cg==';
const PAYHERO_CHANNEL_ID = 6770;
const PAYHERO_API    = 'https://backend.payhero.co.ke/api/v2/payments';
const PAYHERO_STATUS = 'https://backend.payhero.co.ke/api/v2/transaction-status';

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
let pollTimer    = null;
let countdownTimer = null;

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

function setModalState(state) { // 'waiting' | 'success' | 'failed'
  document.getElementById('payStateWaiting').classList.add('popup-hidden');
  document.getElementById('payStateSuccess').classList.add('popup-hidden');
  document.getElementById('payStateFailed').classList.add('popup-hidden');

  if (state === 'waiting') document.getElementById('payStateWaiting').classList.remove('popup-hidden');
  if (state === 'success') document.getElementById('payStateSuccess').classList.remove('popup-hidden');
  if (state === 'failed')  document.getElementById('payStateFailed').classList.remove('popup-hidden');
}

// ── Polling: check transaction status ────────────────────────────────────────
function pollPaymentStatus(reference, timeoutSeconds, onSuccess, onFail) {
  let remaining = timeoutSeconds;

  const updateCountdown = () => {
    const el = document.getElementById('payCountdownDisplay');
    if (el) el.textContent = `Waiting for payment… (${remaining}s)`;
  };

  updateCountdown();

  pollTimer = setInterval(async () => {
    if (remaining <= 0) {
      clearInterval(pollTimer);
      clearInterval(countdownTimer);
      onFail('Payment timed out. Please try again.');
      return;
    }

    try {
      const res = await fetch(`${PAYHERO_STATUS}?reference=${encodeURIComponent(reference)}`, {
        method: 'GET',
        headers: {
          'Authorization': PAYHERO_AUTH,
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        // Non-fatal – continue polling
        return;
      }

      const data = await res.json();
      const status = (data.status || data.payment_status || '').toUpperCase();

      if (status === 'SUCCESS' || status === 'SUCCESSFUL' || status === 'COMPLETE' || status === 'COMPLETED') {
        clearInterval(pollTimer);
        clearInterval(countdownTimer);
        onSuccess(data);
      } else if (status === 'FAILED' || status === 'CANCELLED' || status === 'REJECTED') {
        clearInterval(pollTimer);
        clearInterval(countdownTimer);
        onFail(data.failure_reason || data.message || 'Payment was declined. Please try again.');
      }
      // PENDING — keep polling
    } catch {
      // Network hiccup — keep polling silently
    }
  }, 5000); // check every 5 seconds

  // Countdown tick every second
  countdownTimer = setInterval(() => {
    remaining--;
    updateCountdown();
    if (remaining <= 0) clearInterval(countdownTimer);
  }, 1000);
}

// ── STK push initiator ────────────────────────────────────────────────────────
async function initiateSTKPush(phone, fee, offer) {
  const formattedPhone = phone.replace(/^0/, '254');
  const externalRef = `PESAIN-${Date.now()}`;

  const payload = {
    amount:             fee,
    phone_number:       formattedPhone,
    channel_id:         PAYHERO_CHANNEL_ID,
    provider:           'm-pesa',
    external_reference: externalRef,
    customer_name:      localStorage.getItem('pesain_name') || 'PesaIn Customer',
    callback_url:       'https://pesain.app/callback', // placeholder — update if you have a real endpoint
  };

  const res = await fetch(PAYHERO_API, {
    method: 'POST',
    headers: {
      'Authorization': PAYHERO_AUTH,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Request failed (${res.status})`);
  }

  const data = await res.json();
  return { reference: data.reference || externalRef, data };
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

    // Update status text based on progress thresholds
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
      // Loading complete — reveal content
      if (loaderOverlay) loaderOverlay.classList.add('loader-hidden');
      if (headerEl) headerEl.style.display = '';
      if (mainEl)   mainEl.style.display   = '';
    }
  }

  requestAnimationFrame(tickLoader);

  // ── (rest of page init continues below — runs immediately but hidden) ─────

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

  // Cancel buttons
  document.getElementById('payCancelBtn').addEventListener('click', () => {
    clearInterval(pollTimer);
    clearInterval(countdownTimer);
    hideModal();
    const sb = document.getElementById('submitAppBtn');
    if (sb) { sb.disabled = false; sb.textContent = `Submit & Pay KSh ${offer.fee.toLocaleString()} Service Fee`; }
  });

  document.getElementById('payFailCancelBtn').addEventListener('click', () => {
    hideModal();
    const sb = document.getElementById('submitAppBtn');
    if (sb) { sb.disabled = false; sb.textContent = `Submit & Pay KSh ${offer.fee.toLocaleString()} Service Fee`; }
  });

  document.getElementById('payRetryBtn').addEventListener('click', () => {
    setModalState('waiting');
    const phone = localStorage.getItem('pesain_phone') || '';
    initiateAndPoll(phone, offer);
  });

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
      submitBtn.textContent = 'Sending STK Push…';

      // Fill modal static fields
      document.getElementById('payModalPhone').textContent  = phone;
      document.getElementById('payModalFeeAmt').textContent = offer.fee.toLocaleString();

      // Show modal in waiting state
      setModalState('waiting');
      showModal();

      initiateAndPoll(phone, offer);
    });
  }

  async function initiateAndPoll(phone, offer) {
    try {
      const { reference } = await initiateSTKPush(phone, offer.fee, offer);

      pollPaymentStatus(
        reference,
        90,  // 90-second timeout
        () => handlePaymentSuccess(offer, phone),
        (reason) => {
          setModalState('failed');
          const el = document.getElementById('payFailReason');
          if (el) el.textContent = reason;
        },
      );
    } catch (err) {
      setModalState('failed');
      const el = document.getElementById('payFailReason');
      if (el) el.textContent = err.message || 'Could not reach payment server. Check your connection.';
    }
  }
});
