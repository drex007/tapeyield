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
            <span className="nav-icon" aria-hidden="true">◉</span> Auto Vault
          </button>
          <p className="nav-label">Portfolio</p>
          <button className="nav-item" data-page="miners">
            <span className="nav-icon" aria-hidden="true">⌘</span> My miners
            <span className="nav-count">3</span>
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
                <p className="lede">Rent verified mining power or earn optimized yield without managing a single circuit.</p>
              </div>
              <div className="heading-actions">
                <button className="button secondary" data-page="marketplace">Explore miners</button>
                <button className="button primary" data-action="open-deposit">Deposit &amp; earn</button>
              </div>
            </div>

            <div className="metric-grid" aria-label="Protocol metrics">
              <article className="metric-card featured">
                <div className="metric-label">Auto Vault APY <span className="help" title="Projected annual yield. Variable and not guaranteed.">?</span></div>
                <div className="metric-value lime">18.42%</div>
                <div className="metric-foot"><span className="trend-up">↗ 2.1%</span><span>30d change</span></div>
                <div className="sparkline" aria-hidden="true">
                  <svg viewBox="0 0 220 58" preserveAspectRatio="none"><path className="spark-fill" d="M0 52 C18 42, 28 48, 43 36 S70 45, 88 26 S116 36, 133 20 S163 30, 178 14 S204 18, 220 4 L220 58 L0 58 Z"/><path d="M0 52 C18 42, 28 48, 43 36 S70 45, 88 26 S116 36, 133 20 S163 30, 178 14 S204 18, 220 4"/></svg>
                </div>
              </article>
              <article className="metric-card">
                <div className="metric-label">Total value locked</div>
                <div className="metric-value">$2.84M</div>
                <div className="metric-foot"><span className="trend-up">↗ $184K</span><span>this week</span></div>
                <div className="mini-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
              </article>
              <article className="metric-card">
                <div className="metric-label">Verified hashrate</div>
                <div className="metric-value">8.47 PH/s</div>
                <div className="metric-foot"><span className="trend-up">↗ 12.8%</span><span>7d change</span></div>
                <div className="hash-rings" aria-hidden="true"><i></i><i></i><i></i></div>
              </article>
              <article className="metric-card">
                <div className="metric-label">Active miners</div>
                <div className="metric-value">1,248</div>
                <div className="metric-foot"><span className="online-indicator"></span><span>94.2% online</span></div>
                <div className="avatar-stack" aria-hidden="true"><span>AX</span><span>7C</span><span>Q9</span><span>+1k</span></div>
              </article>
            </div>

            <div className="dashboard-grid">
              <article className="panel top-miners-panel">
                <div className="panel-head">
                  <div><p className="eyebrow">Live ranking</p><h2>Top efficiency miners</h2></div>
                  <button className="text-button" data-page="marketplace">View marketplace</button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Miner</th><th>Efficiency</th><th>Hashrate</th><th>Yield</th><th>Status</th></tr></thead>
                    <tbody id="top-miners-body"></tbody>
                  </table>
                </div>
              </article>

              <article className="panel vault-spotlight">
                <div className="panel-head">
                  <div><p className="eyebrow">One-click strategy</p><h2>Auto Yield Vault</h2></div>
                  <span className="verified-chip">✓ Verified</span>
                </div>
                <div className="allocation-orbit" aria-label="Vault allocation visualization">
                  <div className="orbit-center"><strong>18.42%</strong><span>Projected APY</span></div>
                  <span className="orbit-node node-a">BEM <b>52%</b></span>
                  <span className="orbit-node node-b">OKB <b>28%</b></span>
                  <span className="orbit-node node-c">USDT <b>20%</b></span>
                </div>
                <div className="vault-stats">
                  <div><span>Performance fee</span><strong>7.5%</strong></div>
                  <div><span>Top miners</span><strong>12</strong></div>
                  <div><span>Rebalance</span><strong>6h</strong></div>
                </div>
                <button className="button primary wide" data-action="open-deposit">Start earning</button>
                <p className="microcopy">Withdraw anytime · Yield varies with mining performance</p>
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
              <span>Powered by</span><strong><i className="tiny-mark"></i> X Layer</strong><strong>TapeOut</strong><strong>TapeSend</strong><strong>TapeKit</strong>
              <small id="wallet-integration-status">Live wallet connection · contract actions in preview</small>
            </div>
          </section>

          <section className="page" id="page-marketplace" data-title="Marketplace">
            <div className="page-heading compact-heading">
              <div><p className="eyebrow">Verified hashrate</p><h1>Miner marketplace</h1><p className="lede">Rent productive capacity without buying or managing the underlying circuit.</p></div>
              <button className="button secondary" data-page="miners">List your miner</button>
            </div>
            <div className="market-toolbar">
              <label className="search-box"><span>⌕</span><input id="market-search" type="search" placeholder="Search by miner or circuit ID" /></label>
              <div className="filter-group" aria-label="Marketplace filters">
                <button className="filter active" data-filter="all">All miners</button>
                <button className="filter" data-filter="fixed">Fixed price</button>
                <button className="filter" data-filter="share">Revenue share</button>
              </div>
              <label className="select-wrap"><span className="sr-only">Sort</span><select id="market-sort"><option value="efficiency">Highest efficiency</option><option value="yield">Highest yield</option><option value="price">Lowest price</option></select></label>
            </div>
            <div className="market-summary"><span><b id="market-count">6</b> verified listings</span><span>Median efficiency <b>96.8%</b></span><span>From <b>18 BEM/day</b></span></div>
            <div className="market-grid" id="market-grid"></div>
          </section>

          <section className="page" id="page-miners" data-title="My miners">
            <div className="page-heading compact-heading">
              <div><p className="eyebrow">Owner console</p><h1>My miners</h1><p className="lede">Monitor credentials, claim rewards, and put idle hashrate to work.</p></div>
              <button className="button primary" data-action="open-listing">List a miner</button>
            </div>
            <div className="empty-wallet-banner" id="miner-wallet-banner">
              <div><span className="banner-icon">◫</span><div><strong>Connect your wallet on X Layer</strong><p>Preview miners remain visible until live rig reads are wired in the next integration step.</p></div></div>
              <button className="button secondary" data-action="connect-wallet">Connect wallet</button>
            </div>
            <div className="owner-summary">
              <div><span>Portfolio hashrate</span><strong>468.2 TH/s</strong></div>
              <div><span>Claimable rewards</span><strong className="lime">1,284.62 BEM</strong></div>
              <div><span>Rental earnings</span><strong>284.00 USDT</strong></div>
              <button className="button secondary" data-action="claim-rewards">Claim all</button>
            </div>
            <div className="owned-list" id="owned-list"></div>
          </section>

          <section className="page" id="page-vault" data-title="Auto Vault">
            <div className="page-heading compact-heading">
              <div><p className="eyebrow">Automated allocation</p><h1>Auto Yield Vault</h1><p className="lede">A rule-based strategy that rotates capital toward verified, high-efficiency TapeOut miners.</p></div>
              <div className="vault-apy-header"><span>Projected APY</span><strong>18.42%</strong></div>
            </div>
            <div className="vault-layout">
              <div className="vault-main">
                <article className="panel yield-chart-panel">
                  <div className="panel-head"><div><p className="eyebrow">Performance</p><h2>Vault yield</h2></div><div className="range-tabs"><button>7D</button><button className="active">30D</button><button>90D</button></div></div>
                  <div className="chart-stat"><strong>+1.41%</strong><span>Net return · last 30 days</span></div>
                  <svg className="yield-chart" viewBox="0 0 760 230" role="img" aria-label="Vault yield chart trending upward over 30 days">
                    <defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c7ff3d" stopOpacity=".24"/><stop offset="1" stopColor="#c7ff3d" stopOpacity="0"/></linearGradient></defs>
                    <g className="grid-lines"><path d="M0 35H760M0 95H760M0 155H760M0 215H760"/></g>
                    <path className="chart-area" d="M0 201 C50 188 78 198 122 168 S188 174 229 149 S288 158 332 116 S394 129 438 94 S509 109 550 72 S624 91 664 46 S720 61 760 27 V230 H0Z"/>
                    <path className="chart-line" d="M0 201 C50 188 78 198 122 168 S188 174 229 149 S288 158 332 116 S394 129 438 94 S509 109 550 72 S624 91 664 46 S720 61 760 27"/>
                  </svg>
                  <div className="chart-labels"><span>Oct 28</span><span>Nov 04</span><span>Nov 11</span><span>Nov 18</span><span>Nov 26</span></div>
                </article>
                <article className="panel">
                  <div className="panel-head"><div><p className="eyebrow">Live strategy</p><h2>Current allocation</h2></div><span className="live-chip"><span></span> Rebalanced 2h ago</span></div>
                  <div className="allocation-list" id="allocation-list"></div>
                </article>
              </div>
              <aside className="vault-action-card">
                <div className="action-tabs"><button className="active" data-vault-tab="deposit">Deposit</button><button data-vault-tab="withdraw">Withdraw</button></div>
                <div className="balance-row"><span>Wallet balance</span><span id="wallet-balance">0.00 USDT</span></div>
                <label className="amount-input"><input id="vault-quick-amount" inputMode="decimal" defaultValue="1,000" aria-label="Amount"/><span>USDT</span><button id="max-button">MAX</button></label>
                <div className="quick-amounts"><button data-quick="250">250</button><button data-quick="500">500</button><button data-quick="1000">1,000</button><button data-quick="2500">2,500</button></div>
                <div className="receive-card"><span>You receive</span><strong id="share-preview">998.50 hsUSDT</strong><small>1 hsUSDT ≈ 1.0015 USDT</small></div>
                <div className="transaction-details"><div><span>Projected yearly yield</span><strong id="yield-preview">184.20 USDT</strong></div><div><span>Deposit fee</span><strong>0%</strong></div><div><span>Performance fee</span><strong>7.5% of yield</strong></div></div>
                <button className="button primary wide" data-action="quick-vault-action">Connect wallet to deposit</button>
                <p className="microcopy">Smart contract risk · Variable yield · No lock-up</p>
              </aside>
            </div>
            <article className="risk-card"><span>!</span><div><strong>Yield is variable, not guaranteed</strong><p>Displayed APY and allocation figures are product previews, not verified live performance. Wallet connection is live; contract actions remain disabled until transaction wiring is complete.</p></div><button data-page="how">Read risk details</button></article>
          </section>

          <section className="page" id="page-activity" data-title="Activity">
            <div className="page-heading compact-heading"><div><p className="eyebrow">TapeSend feed</p><h1>Activity &amp; notifications</h1><p className="lede">A complete record of rentals, rewards, allocations, and vault events.</p></div><button className="button secondary" id="mark-read">Mark all as read</button></div>
            <div className="activity-layout">
              <div className="activity-feed" id="activity-feed"></div>
              <aside className="panel tapesend-card"><span className="tapesend-icon">TS</span><h2>TapeSend preview</h2><p>The activity design is ready; live encrypted delivery will be connected in a later integration step.</p><div className="endpoint-row"><span>Wallet</span><code id="tapesend-endpoint">Not connected</code></div><div className="endpoint-row"><span>Delivery</span><strong id="tapesend-delivery">Preview only</strong></div><button className="button secondary wide" disabled>Preferences coming soon</button></aside>
            </div>
          </section>

          <section className="page" id="page-how" data-title="How it works">
            <div className="page-heading compact-heading"><div><p className="eyebrow">Built on X Layer</p><h1>Mining yield, made liquid.</h1><p className="lede">TapeYield connects verified TapeOut mining credentials with renters and passive capital.</p></div></div>
            <div className="how-steps">
              <article><span>01</span><div className="step-icon">⌁</div><h2>Verify</h2><p>The deployed adapter reads Rig Voucher ownership, source circuit metadata, raw power, and marks from X Layer.</p></article>
              <article><span>02</span><div className="step-icon">◇</div><h2>Allocate</h2><p>Owners list capacity and renters choose miners. For the MVP, an authorized allocator manages vault capital.</p></article>
              <article><span>03</span><div className="step-icon">◉</div><h2>Earn</h2><p>Mining rewards flow back on-chain, net of transparent protocol and performance fees.</p></article>
            </div>
            <div className="fees-section">
              <div><p className="eyebrow">Transparent economics</p><h2>We earn when the network works.</h2><p>No subscription. No hidden spread. Fees are displayed before every transaction.</p></div>
              <div className="fee-cards"><article><span>Marketplace fee</span><strong>1.5%</strong><p>Deducted once from successful rental payments.</p></article><article><span>Performance fee</span><strong>7.5%</strong><p>Applied only to yield generated by the Auto Vault.</p></article></div>
            </div>
            <div className="architecture-panel">
              <div><p className="eyebrow">Integration map</p><h2>Native to the TapeOut stack</h2></div>
              <div className="architecture-flow"><span>Your wallet</span><i></i><span>TapeYield DeWEB</span><i></i><span>X Layer contracts</span><i></i><span>TapeOut miners</span></div>
              <div className="tech-tags"><span>DeWEB container</span><span>TapeSend events</span><span>TapeKit access</span><span>Direct RPC reads</span><span>OKX Wallet</span></div>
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
        <label className="field"><span>Miner</span><select id="listing-miner"><option>Vector-7 · CIR-0x8F21</option><option>Nebula Core · CIR-0x42C9</option><option>Atlas-11 · CIR-0x77D4</option></select></label>
        <div className="field-row"><label className="field"><span>Pricing model</span><select id="listing-model"><option value="fixed">Fixed price</option><option value="share">Revenue share</option></select></label><label className="field"><span>Duration</span><select defaultValue="14 days"><option>7 days</option><option>14 days</option><option>30 days</option></select></label></div>
        <label className="field"><span id="price-label">Daily price</span><div className="input-suffix"><input id="listing-price" type="number" defaultValue="42" min="1" required/><b id="price-unit">BEM / day</b></div></label>
        <div className="terms-preview"><div><span>Estimated gross</span><strong id="listing-gross">588 BEM</strong></div><div><span>Marketplace fee (1.5%)</span><strong id="listing-fee">8.82 BEM</strong></div><div><span>You receive</span><strong className="lime" id="listing-net">579.18 BEM</strong></div></div>
        <label className="check-row"><input type="checkbox" required/><span>I understand that mining yield and miner availability can vary.</span></label>
        <button className="button primary wide" type="submit">Create listing</button>
      </form>
    </section>

    <section className="modal" id="rent-modal" role="dialog" aria-modal="true" aria-labelledby="rent-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <p className="eyebrow">Rental checkout</p><h2 id="rent-title">Rent <span id="rent-miner-name">miner</span></h2>
      <div className="rent-summary" id="rent-summary"></div>
      <div className="transaction-details"><div><span>Rental subtotal</span><strong id="rent-subtotal">0 BEM</strong></div><div><span>Protocol fee</span><strong>Included</strong></div><div><span>Network fee</span><strong>~0.002 OKB</strong></div></div>
      <button className="button primary wide" data-action="confirm-rental">Connect wallet to rent</button><p className="microcopy">Temporary mining rights end automatically at expiry.</p>
    </section>

    <section className="modal" id="deposit-modal" role="dialog" aria-modal="true" aria-labelledby="deposit-title" hidden>
      <button className="modal-close" data-action="close-modal" aria-label="Close">×</button>
      <p className="eyebrow">Auto Yield Vault</p><h2 id="deposit-title">Deposit &amp; start earning</h2>
      <div className="token-tabs"><button className="active">USDT</button><button>OKB</button><button>BEM</button></div>
      <div className="balance-row"><span>Available</span><span id="modal-balance">0.00 USDT</span></div>
      <label className="amount-input large"><input id="deposit-amount" defaultValue="1,000" inputMode="decimal" aria-label="Deposit amount"/><span>USDT</span></label>
      <div className="deposit-projection"><span>Projected annual yield</span><strong id="deposit-yield">+184.20 USDT</strong><small>At current 18.42% APY · variable</small></div>
      <button className="button primary wide" data-action="confirm-deposit">Connect wallet to deposit</button>
      <p className="legal-copy">Wallet and X Layer detection are live. Contract transactions are still preview-only, so no funds will move.</p>
    </section>

    <div className="toast-region" id="toast-region" aria-live="polite"></div>
  </>;
}
