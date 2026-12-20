export const STAGE_INNER = `  <div id="shaker">
    <div id="bg"></div>
    <div id="envLayer">
      <div id="envTop" class="env-half top"><div class="env-art"></div><div class="env-tint"></div><div class="env-badge"></div></div>
      <div id="envBot" class="env-half bot"><div class="env-art"></div><div class="env-tint"></div><div class="env-badge"></div></div>
      <div id="envSeam"></div>
    </div>
    <div id="arenaGlow"></div>

    <div id="enemyHand"></div>
    <div id="enemyHandCount"></div>
    <div id="quest-1" class="quest-badge" data-kind="quest" data-owner="1"></div>
    <div id="res-1" class="res-badge"></div>
    <div id="weapon-1" class="weapon-slot" data-kind="weapon" data-owner="1"></div>
    <div id="hero-1" class="hero" data-kind="hero" data-owner="1"></div>
    <div id="power-1" class="power" data-kind="power" data-owner="1"></div>
    <div id="mana-1"></div>
    <div id="deck-1" class="deck" data-deck="1"></div>
    <button id="grave-1" class="grave-btn" title="View Enemy Graveyard">&#9760; 0</button>

    <div id="board-1" class="board"></div>
    <div id="board-0" class="board"></div>

    <div id="quest-0" class="quest-badge" data-kind="quest" data-owner="0"></div>
    <div id="res-0" class="res-badge"></div>
    <div id="weapon-0" class="weapon-slot" data-kind="weapon" data-owner="0"></div>
    <div id="hero-0" class="hero" data-kind="hero" data-owner="0"></div>
    <div id="power-0" class="power" data-kind="power" data-owner="0"></div>
    <div id="mana-0"></div>
    <div id="deck-0" class="deck" data-deck="0"></div>
    <button id="grave-0" class="grave-btn" title="View Your Graveyard">&#9760; 0</button>
    <div id="comboBadge">&#10022; COMBO ACTIVE</div>
    <button id="endTurn" disabled>END TURN</button>
    <div id="forgeDropZone" aria-hidden="true">
      <div class="fdz-ico">&#9874;</div>
      <div class="fdz-title" id="fdzTitle">RO FORGE</div>
      <div class="fdz-sub" id="fdzSub">Drop to Refine (1 Mana)</div>
    </div>
    <div id="hand"></div>

    <div id="topbar">
      <button id="muteBtn" class="icon-btn" title="Mute / unmute" aria-label="Mute"></button>
      <button id="bgmBtn" class="icon-btn" title="Toggle Fantasy BGM" aria-label="BGM"></button>
      <button id="fsBtn" class="icon-btn" title="Fullscreen" aria-label="Fullscreen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="#f0dcae" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg></button>
      <button id="langBtn" class="lang-pill-btn" type="button" title="Switch Language (English / ไทย)">EN</button>
      <button id="autoBtn" class="auto-pill-btn" type="button" title="Toggle Auto-Play (Bot plays your turns for bug testing)"><span class="auto-dot"></span><span class="auto-lbl">AUTO</span></button>
      <button id="homeBtn" class="icon-btn" title="Change Class" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="#f0dcae"/></svg></button>
      <span id="turnInfo"></span>
    </div>
    <div id="historyBar"></div>
    <div id="castBar-1" class="cast-bar"><div class="cast-label"></div><div class="cast-track"><div class="cast-fill"></div></div></div>
    <div id="castBar-0" class="cast-bar"><div class="cast-label"></div><div class="cast-track"><div class="cast-fill"></div></div></div>
    <div id="emoteWheel"></div>
    <div id="logPanel"><button id="logToggle">&#9662; Combat Log</button><ol id="log"></ol></div>
  </div>

  <canvas id="vfxCanvas" width="1600" height="900"></canvas>
  <svg id="arrowLayer" viewBox="0 0 1600 900">
    <defs><marker id="ah" viewBox="0 0 10 10" refX="4" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#ff6a3d"/></marker></defs>
    <path id="arrowGlow" d=""/>
    <path id="arrowPath" d="" marker-end="url(#ah)"/>
    <circle id="arrowTip" r="20" cx="-100" cy="-100"/>
  </svg>
  <div id="fx"></div>
  <div id="drawLayer"></div>
  <div id="dragLayer"></div>
  <div id="preview"></div>
  <div id="deckTip"></div>
  <div id="reveal"></div>
  <div id="banner"></div>
  <div id="toast"></div>
  <div id="trapReveal">
    <div id="trBanner" class="tr-banner">&#9888; ENEMY TRAP ACTIVATED!</div>
    <div class="tr-stage">
      <div class="tr-ring"></div>
      <div id="trCardWrap" class="tr-card-wrap"></div>
    </div>
    <div id="trSub" class="tr-sub"></div>
  </div>
  <div id="locCutscene">
    <div class="lc-veil"></div>
    <div class="lc-bars"></div>
    <div class="lc-sigil"></div>
    <div class="lc-cutin">
      <div id="lcCutinBg" class="lc-cutin-bg"></div>
      <div class="lc-cutin-grad"></div>
    </div>
    <div class="lc-flare"></div>
    <div class="lc-impact-layer"><div class="lc-impact-slash"></div></div>
    <div class="lc-wave"></div>
    <div class="lc-flash"></div>
    <div class="lc-typo">
      <div id="lcKicker" class="lc-kicker">&#10022; TERRITORY LIBERATION &middot; RUNE-MIDGARTS &#10022;</div>
      <div id="lcTitle" class="lc-title">PRONTERA SANCTUARY</div>
      <div class="lc-divider"></div>
      <div id="lcLore" class="lc-lore"></div>
    </div>
    <div class="lc-skip">Click to skip &raquo;</div>
  </div>
  <div id="turnFuse"><div class="tf-track"><div id="tfBar" class="tf-bar"><div class="tf-spark"></div></div></div></div>
  <div id="turnTimerPill">&#9203; 15s</div>
<div id="clsModal"></div>`;
