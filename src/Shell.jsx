export default function Shell() {
  return <>
<a className="skip-link" href="#main-content">Skip to content</a>

    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <a className="brand" href="#dashboard" data-nav="dashboard" aria-label="TapeYield home">
          <span className="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>tape<span>yield</span></span>
        </a>

        <nav className="side-nav">
          <p className="nav-label">Overview</p>
          <button className="nav-item active" data-page="dashboard">
            <span className="nav-icon" aria-hidden="true">⌁</span> Dashboard
          </button>
          <button className="nav-item" data-page="marketplace">
            <span className="nav-icon" aria-hidden="true">◇</span> Marketplace
          </button>
          <button className="nav-item" data-page="vault">
            <span className="nav-icon" aria-hidden="true">◉</span> Vault pilot
          </button>
          <p className="nav-label">Portfolio</p>
          <button className="nav-item" data-page="miners">
            <span className="nav-icon" aria-hidden="true">⌘</span> My miners
            <span className="nav-count" id="owned-count">0</span>
          </button>
          <button className="nav-item" data-page="activity">
            <span className="nav-icon" aria-hidden="true">◷</span> Activity
            <span className="unread-dot" aria-label="3 unread"></span>
          </button>
        </nav>

        <div className="sidebar-foot">
          <button className="nav-item" data-page="how">
            <span className="nav-icon" aria-hidden="true">?</span> How it works
          </button>
          <div className="protocol-card">
            <div className="protocol-top"><span className="pulse-dot"></span> Protocol live</div>
            <div className="protocol-row"><span>X Layer</span><strong>196</strong></div>
            <div className="protocol-row"><span>Block</span><strong id="block-number">—</strong></div>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button className="mobile-brand" data-page="dashboard" aria-label="Go to dashboard">
            <span className="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
          </button>
          <div className="network-pill" id="network-pill" title="X Layer mainnet · chain 196">
            <span className="network-orb"></span>
            <span id="network-label">X Layer</span>
            <span className="chevron">⌄</span>
          </div>
          <div className="top-actions">
            <div className="data-status"><span></span> Data refreshed <time id="last-updated">just now</time></div>
            <button className="icon-button" id="notifications-button" aria-label="Open notifications">
              <span aria-hidden="true">♧</span><i className="notification-badge">3</i>
            </button>
            <button className="wallet-button" id="wallet-button">
              <span className="wallet-symbol" aria-hidden="true">◫</span>
              <span className="wallet-label">Connect wallet</span>
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex="-1">
          <section className="page active" id="page-dashboard" data-title="Dashboard">
            <div className="page-heading dashboard-heading">
              <div>
                <p className="eyebrow">TapeOut yield layer</p>
                <h1>Put every hash to work.</h1>
                <p className="lede">List and rent verified TapeOut miner access with USDT0 settlement on X Layer.</p>
              </div>
              <div className="heading-actions">
                <button className="button secondary" data-page="marketplace">Explore miners</button>
                <button className="button primary" data-page="miners">List your miner</button>
              </div>
            </div>

            <div className="metric-grid" aria-label="Protocol metrics">
              <article className="metric-card featured">
                <div className="metric-label">Marketplace listings <span className="help" title="Listings recorded by the deployed TapeYield marketplace.">?</span></div>
                <div className="metric-value lime" id="metric-listings">—</div>
                <div className="metric-foot"><span className="online-indicator"></span><span>Live on X Layer</span></div>
                <div className="sparkline" aria-hidden="true">
                  <svg viewBox="0 0 220 58" preserveAspectRatio="none"><path className="spark-fill" d="M0 52 C18 42, 28 48, 43 36 S70 45, 88 26 S116 36, 133 20 S163 30, 178 14 S204 18, 220 4 L220 58 L0 58 Z"/><path d="M0 52 C18 42, 28 48, 43 36 S70 45, 88 26 S116 36, 133 20 S163 30, 178 14 S204 18, 220 4"/></svg>
                </div>
              </article>
              <article className="metric-card">
                <div className="metric-label">Vault V1 assets</div>
                <div className="metric-value" id="metric-tvl">—</div>
                <div className="metric-foot"><span>Legacy withdrawals only</span></div>
                <div className="mini-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
              </article>
              <article className="metric-card">
                <div className="metric-label">TapeOut total power</div>
                <div className="metric-value" id="metric-power">—</div>
                <div className="metric-foot"><span>Raw on-chain power units</span></div>
                <div className="hash-rings" aria-hidden="true"><i></i><i></i><i></i></div>
              </article>
              <article className="metric-card">
                <div className="metric-label">Rig vouchers</div>
                <div className="metric-value" id="metric-miners">—</div>
                <div className="metric-foot"><span className="online-indicator"></span><span>Canonical TapeOut supply</span></div>
                <div className="avatar-stack" aria-hidden="true"><span>AX</span><span>7C</span><span>Q9</span><span>+1k</span></div>
              </article>
            </div>

            <div className="dashboard-grid">
              <article className="panel top-miners-panel">
                <div className="panel-head">
                  <div><p className="eyebrow">TapeOut network</p><h2>Verified rig sample</h2></div>
                  <button className="text-button" data-page="marketplace">View marketplace</button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Miner</th><th>Credential</th><th>Raw power</th><th>Marks</th><th>Last sync</th></tr></thead>
                    <tbody id="top-miners-body"></tbody>
                  </table>
                </div>
              </article>

              <article className="panel vault-spotlight">
                <div className="panel-head">
                  <div><p className="eyebrow">Deployed pilot</p><h2>Vault V2</h2></div>
                  <span className="verified-chip">Onboarding</span>
                </div>
                <div className="allocation-orbit" aria-label="Vault allocation visualization">
                  <div className="orbit-center"><strong data-vault-total-assets>—</strong><span>Total assets</span></div>
                  <span className="orbit-node node-a">ERC-4626</span>
                  <span className="orbit-node node-b">USDT0</span>
                  <span className="orbit-node node-c">X Layer</span>
                </div>
                <div className="vault-stats">
                  <div><span>Performance fee</span><strong data-vault-performance-fee>—</strong></div>
                  <div><span>Idle liquidity</span><strong data-vault-liquidity>—</strong></div>
                  <div><span>Yield/APY</span><strong>Not reported</strong></div>
                </div>
                <button className="button secondary wide" data-page="vault">View vault status</button>
                <p className="microcopy">New deposits disabled until a real miner operator is approved</p>
              </article>
            </div>

            <article className="panel recent-panel">
              <div className="panel-head">
                <div><p className="eyebrow">New opportunities</p><h2>Recently listed</h2></div>
                <div className="live-chip"><span></span> Live market</div>
              </div>
              <div className="listing-grid" id="recent-listings"></div>
            </article>

            <div className="integration-strip">
              <span>Integrated with</span><strong><i className="tiny-mark"></i> X Layer</strong><strong>TapeOut Rig Voucher</strong><strong>USDT0</strong>
              <small id="wallet-integration-status">Live X Layer reads · connect to transact</small>
            </div>
          </section>

          <section className="page" id="page-marketplace" data-title="Marketplace">
            <div className="page-heading compact-heading">
              <div><p className="eyebrow">Verified credentials</p><h1>Miner marketplace</h1><p className="lede">Rent time-bound TapeYield usage rights without transferring the underlying Rig Voucher.</p></div>
              <button className="button secondary" data-page="miners">List your miner</button>
            </div>
            <div className="market-toolbar">
              <label className="search-box"><span>⌕</span><input id="market-search" type="search" placeholder="Search by miner or circuit ID" /></label>
              <div className="filter-group" aria-label="Marketplace filters">
                <button className="filter active" data-filter="all">All miners</button>
                <button className="filter" data-filter="available">Available</button>
                <button className="filter" data-filter="rented">Rented</button>
              </div>
              <label className="select-wrap"><span className="sr-only">Sort</span><select id="market-sort"><option value="newest">Newest listing</option><option value="power">Highest raw power</option><option value="price">Lowest price</option></select></label>
            </div>
            <div className="market-summary"><span><b id="market-count">0</b> active listings</span><span>Pricing <b>Fixed USDT0</b></span><span>From <b id="market-min-rate">—</b></span></div>
            <div className="market-grid" id="market-grid"></div>
          </section>

          <section className="page" id="page-miners" data-title="My miners">
            <div className="page-heading compact-heading">
              <div><p className="eyebrow">Owner console</p><h1>My miners</h1><p className="lede">Read your canonical TapeOut credentials and list idle rigs for rent.</p></div>
              <button className="button primary" data-action="open-listing">List a miner</button>
            </div>
            <div className="empty-wallet-banner" id="miner-wallet-banner">
              <div><span className="banner-icon">◫</span><div><strong>Connect your wallet on X Layer</strong><p>Your TapeOut Rig Vouchers will be read directly from the canonical contract.</p></div></div>
              <button className="button secondary" data-action="connect-wallet">Connect wallet</button>
            </div>
            <div className="owner-summary">
              <div><span>Portfolio raw power</span><strong id="owner-power">—</strong></div>
              <div><span>Vault position</span><strong className="lime" id="owner-vault-assets">0.00 USDT0</strong></div>
              <div><span>Vault shares</span><strong id="owner-shares">0.0000 tySHARE</strong></div>
              <a className="button secondary" href="https://www.okx.com/web3/explorer/xlayer/address/0x9cfc959cd42B2e1d39a0d850c528210E818AE520" target="_blank" rel="noreferrer">Rig contract ↗</a>
            </div>
            <div className="owned-list" id="owned-list"></div>
          </section>

          <section className="page" id="page-vault" data-title="Vault pilot">
            <div className="page-heading compact-heading">
              <div><p className="eyebrow">Marketplace-first pilot</p><h1>Vault V2 is deployed, not open</h1><p className="lede">New deposits remain disabled until TapeYield approves a real TapeOut miner operator. Existing Vault V1 holders can still withdraw available liquidity.</p></div>
              <div className="vault-apy-header"><span>Deposit status</span><strong>Disabled</strong></div>
            </div>
            <div className="vault-layout">
              <div className="vault-main">
                <article className="panel yield-chart-panel">
                  <div className="panel-head"><div><p className="eyebrow">Live accounting</p><h2>ERC-4626 vault state</h2></div><span className="verified-chip">✓ On-chain</span></div>
                  <div className="chart-stat"><strong data-vault-total-assets>—</strong><span>Total assets, including reported miner principal</span></div>
                  <div className="vault-accounting-grid">
                    <div><span>Immediately withdrawable</span><strong data-vault-liquidity>—</strong></div>
                    <div><span>Performance fee</span><strong data-vault-performance-fee>—</strong></div>
                    <div><span>Deposit fee</span><strong>0%</strong></div>
                    <div><span>Share token</span><strong>tySHARE</strong></div>
                  </div>
                  <p className="microcopy">This page reads legacy Vault V1 accounting for withdrawal support. Vault V2 remains empty and deposit-disabled during operator onboarding.</p>
                </article>
                <article className="panel">
                  <div className="panel-head"><div><p className="eyebrow">Live strategy</p><h2>Current accounting split</h2></div><span className="live-chip"><span></span> X Layer state</span></div>
                  <div className="allocation-list" id="allocation-list"></div>
                </article>
              </div>
              <aside className="vault-action-card">
                <div className="action-tabs"><button data-vault-tab="deposit" disabled>Deposit unavailable</button><button className="active" data-vault-tab="withdraw">Withdraw V1</button></div>
                <div className="balance-row"><span>Available</span><span id="wallet-balance">0.00 USDT0</span></div>
                <label className="amount-input"><input id="vault-quick-amount" inputMode="decimal" defaultValue="1" aria-label="Amount"/><span>USDT0</span><button id="max-button">MAX</button></label>
                <div className="quick-amounts"><button data-quick="250">250</button><button data-quick="500">500</button><button data-quick="1000">1,000</button><button data-quick="2500">2,500</button></div>
                <div className="receive-card"><span id="receive-label">Shares burned</span><strong id="share-preview">—</strong><small>Calculated by the deployed Vault V1 contract</small></div>
                <div className="transaction-details"><div><span>Projected yearly yield</span><strong id="yield-preview">Not reported on-chain</strong></div><div><span>Deposit fee</span><strong>0%</strong></div><div><span>Performance fee</span><strong data-vault-performance-fee>—</strong></div></div>
                <button className="button primary wide" data-action="quick-vault-action">Connect wallet to withdraw</button>
                <p className="microcopy">Withdrawal availability depends on idle Vault V1 liquidity</p>
              </aside>
            </div>
            <article className="risk-card"><span>!</span><div><strong>Marketplace-first safety mode</strong><p>Vault V2 is deployed but cannot accept deposits until owner bootstrap. TapeYield is not advertising or accepting new yield deposits during this pilot.</p></div><button data-page="how">Read architecture</button></article>
          </section>

          <section className="page" id="page-activity" data-title="Activity">
            <div className="page-heading compact-heading"><div><p className="eyebrow">Session activity</p><h1>Confirmed transactions</h1><p className="lede">Marketplace, usage-gate, and vault transactions confirmed from this browser session.</p></div><button className="button secondary" id="mark-read">Mark all as read</button></div>
            <div className="activity-layout">
              <div className="activity-feed" id="activity-feed"></div>
              <aside className="panel tapesend-card"><span className="tapesend-icon">TX</span><h2>On-chain evidence</h2><p>Every transaction shown here links directly to the X Layer explorer. No external notification service is represented as integrated.</p><div className="endpoint-row"><span>Wallet</span><code id="activity-wallet">Not connected</code></div><div className="endpoint-row"><span>Source</span><strong>Confirmed receipts</strong></div><button className="button secondary wide" disabled>TapeSend: roadmap</button></aside>
            </div>
          </section>

          <section className="page" id="page-how" data-title="How it works">
            <div className="page-heading compact-heading"><div><p className="eyebrow">Built on X Layer</p><h1>Verified miner access, on-chain.</h1><p className="lede">TapeYield connects verified TapeOut mining credentials with renters through transparent USDT0 payments and gated usage requests.</p></div></div>
            <div className="how-steps">
              <article><span>01</span><div className="step-icon">⌁</div><h2>Verify</h2><p>The deployed adapter reads Rig Voucher ownership, source circuit metadata, raw power, and marks from X Layer.</p></article>
              <article><span>02</span><div className="step-icon">◇</div><h2>Rent</h2><p>Owners set fixed USDT0 terms, while the marketplace records one active TapeYield rental per miner.</p></article>
              <article><span>03</span><div className="step-icon">◉</div><h2>Request</h2><p>The live Rental Gate accepts workload commitments only from the active renter and completion only from the current voucher owner.</p></article>
            </div>
            <div className="fees-section">
              <div><p className="eyebrow">Transparent economics</p><h2>We earn when the network works.</h2><p>No subscription. No hidden spread. Fees are displayed before every transaction.</p></div>
              <div className="fee-cards"><article><span>Marketplace fee</span><strong id="marketplace-fee">—</strong><p>Deducted once from successful rental payments.</p></article><article><span>Performance fee</span><strong data-vault-performance-fee>—</strong><p>Applied only to returned vault profit above unrecovered losses.</p></article></div>
            </div>
            <div className="architecture-panel">
              <div><p className="eyebrow">Integration map</p><h2>Verifiable X Layer architecture</h2></div>
              <div className="architecture-flow"><span>Your wallet</span><i></i><span>DeWEB-ready app</span><i></i><span>TapeYield contracts</span><i></i><span>TapeOut Rig Voucher</span></div>
              <div className="tech-tags"><span>Rig Voucher data</span><span>Rental access gate</span><span>Direct RPC reads</span><span>USDT0</span><span>OKX Wallet</span></div>
            </div>
          </section>
        </main>
      </div>
    </div>

    <nav className="mobile-nav" aria-label="Mobile navigation">
      <button className="active" data-page="dashboard"><span>⌁</span>Home</button>
      <button data-page="marketplace"><span>◇</span>Market</button>
      <button data-page="vault"><span>◉</span>Vault</button>
      <button data-page="miners"><span>⌘</span>Miners</button>
      <button data-page="activity"><span>◷</span>Activity</button>
    </nav>

    <div className="modal-backdrop" id="modal-backdrop" hidden></div>
    <section className="modal" id="wallet-modal" role="dialog" aria-modal="true" aria-labelledby="wallet-modal-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <div className="modal-mark"><span className="brand-mark"><i></i><i></i><i></i></span></div>
      <p className="eyebrow">X Layer network</p><h2 id="wallet-modal-title">Connect a wallet</h2><p className="modal-intro">Choose an EVM wallet to access your miners and transact. Browsing is always public.</p>
      <button className="wallet-option" data-wallet="okx"><span className="okx-grid">▦</span><span><strong>OKX Wallet</strong><small>Recommended for X Layer</small></span><i>›</i></button>
      <button className="wallet-option" data-wallet="browser"><span className="fox-icon">◆</span><span><strong>Browser wallet</strong><small>MetaMask or compatible</small></span><i>›</i></button>
      <p className="legal-copy">By connecting, you agree to the Terms and acknowledge protocol risks.</p>
    </section>

    <section className="modal wide-modal" id="listing-modal" role="dialog" aria-modal="true" aria-labelledby="listing-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <p className="eyebrow">Owner flow</p><h2 id="listing-title">List miner for rent</h2><p className="modal-intro">Set terms for temporary access. Your credential remains in your wallet while the marketplace records rental rights.</p>
      <form id="listing-form">
        <label className="field"><span>Miner</span><select id="listing-miner"><option value="">Connect wallet to load rigs</option></select></label>
        <div className="field-row"><label className="field"><span>Minimum rental days</span><input id="listing-min-days" type="number" defaultValue="7" min="1" max="365" required/></label><label className="field"><span>Maximum rental days</span><input id="listing-max-days" type="number" defaultValue="30" min="1" max="365" required/></label></div>
        <label className="field"><span>Daily price</span><div className="input-suffix"><input id="listing-price" type="number" defaultValue="1" min="0.000001" step="0.000001" required/><b>USDT0 / day</b></div></label>
        <div className="terms-preview"><div><span>Gross at minimum term</span><strong id="listing-gross">7.00 USDT0</strong></div><div><span>Marketplace fee</span><strong id="listing-fee">0.11 USDT0</strong></div><div><span>You receive</span><strong className="lime" id="listing-net">6.89 USDT0</strong></div></div>
        <label className="check-row"><input type="checkbox" required/><span>I understand that mining yield and miner availability can vary.</span></label>
        <button className="button primary wide" type="submit">Create listing</button>
      </form>
    </section>

    <section className="modal" id="rent-modal" role="dialog" aria-modal="true" aria-labelledby="rent-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <p className="eyebrow">Rental checkout</p><h2 id="rent-title">Rent <span id="rent-miner-name">miner</span></h2>
      <div className="rent-summary" id="rent-summary"></div>
      <label className="field"><span>Rental duration</span><div className="input-suffix"><input id="rent-duration" type="number" min="1" max="365" defaultValue="1"/><b>days</b></div><small id="rent-duration-help">Allowed term</small></label>
      <div className="transaction-details"><div><span>Rental subtotal</span><strong id="rent-subtotal">0 USDT0</strong></div><div><span>Protocol fee</span><strong>Included</strong></div><div><span>Network fee</span><strong>Wallet estimate</strong></div></div>
      <button className="button primary wide" data-action="confirm-rental">Connect wallet to rent</button><p className="microcopy">TapeYield usage rights end automatically at expiry; TapeOut native permissions are unchanged.</p>
    </section>

    <section className="modal" id="usage-modal" role="dialog" aria-modal="true" aria-labelledby="usage-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <p className="eyebrow">Renter-only access</p><h2 id="usage-title">Request usage for <span id="usage-miner-name">miner</span></h2>
      <p className="modal-intro">The access gate checks your active rental on-chain before recording this workload commitment. The current Rig Voucher owner must complete the request.</p>
      <label className="field"><span>Workload reference</span><input id="usage-workload-reference" type="text" minLength="4" maxLength="160" placeholder="e.g. proof-job-2026-001"/></label>
      <button className="button primary wide" data-action="confirm-usage">Submit gated request</button>
      <p className="microcopy">Only a hash of this reference is stored on-chain. This workflow does not change TapeOut's native miner permissions.</p>
    </section>

    <section className="modal" id="deposit-modal" role="dialog" aria-modal="true" aria-labelledby="deposit-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <p className="eyebrow">TapeYield Vault V2</p><h2 id="deposit-title">Deposits are not open</h2>
      <div className="token-tabs"><button className="active" disabled>USDT0</button></div>
      <div className="balance-row"><span>Available</span><span id="modal-balance">0.00 USDT0</span></div>
      <label className="amount-input large"><input id="deposit-amount" defaultValue="1" inputMode="decimal" aria-label="Deposit amount"/><span>USDT0</span></label>
      <div className="deposit-projection"><span>Vault shares quoted</span><strong id="deposit-yield">—</strong><small>Read directly from previewDeposit on X Layer</small></div>
      <button className="button primary wide" data-action="confirm-deposit" disabled>Operator onboarding pending</button>
      <p className="legal-copy">TapeYield will enable deposits only after a real TapeOut miner operator is reviewed and approved.</p>
    </section>

    <div className="toast-region" id="toast-region" aria-live="polite"></div>
  </>;
}
