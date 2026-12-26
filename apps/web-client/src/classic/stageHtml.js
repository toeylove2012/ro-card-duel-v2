export const STAGE_INNER = `  <div id="shaker">
    <div id="bg"></div>
    <div id="envLayer">
      <div id="envTop" class="env-half top"><div class="env-art"></div><div class="env-tint"></div><div class="env-badge"></div></div>
      <div id="envBot" class="env-half bot"><div class="env-art"></div><div class="env-tint"></div><div class="env-badge"></div></div>
      <div id="envSeam"></div>
    </div>
    <div id="arenaGlow"></div>
    <div id="stageShade" aria-hidden="true"></div>
    <canvas id="vfxDecal" width="1600" height="900" aria-hidden="true"></canvas>

    <div id="enemyHand"></div>
    <div id="enemyHandCount"></div>
    <div id="quest-1" class="quest-badge" data-kind="quest" data-owner="1"></div>
    <div id="res-1" class="res-badge"></div>
    <div id="weapon-1" class="weapon-slot" data-kind="weapon" data-owner="1"></div>
    <div id="hero-1" class="hero" data-kind="hero" data-owner="1"></div>
    <div id="power-1" class="power" data-kind="power" data-owner="1"></div>
    <div id="mana-1"></div>
    <div id="mem-1" class="mem-ctr" aria-live="polite"></div>
    <div id="deck-1" class="deck" data-deck="1"></div>
    <button id="grave-1" class="grave-btn" title="View Enemy Graveyard">&#9760; 0</button>

    <div id="board-1" class="board"></div>
    <div id="board-0" class="board"></div>
    <div id="corpseLayer" aria-hidden="true"></div>

    <div id="quest-0" class="quest-badge" data-kind="quest" data-owner="0"></div>
    <div id="res-0" class="res-badge"></div>
    <div id="weapon-0" class="weapon-slot" data-kind="weapon" data-owner="0"></div>
    <div id="hero-0" class="hero" data-kind="hero" data-owner="0"></div>
    <div id="power-0" class="power" data-kind="power" data-owner="0"></div>
    <div id="mana-0"></div>
    <div id="mem-0" class="mem-ctr" aria-live="polite"></div>
    <div id="deck-0" class="deck" data-deck="0"></div>
    <button id="grave-0" class="grave-btn" title="View Your Graveyard">&#9760; 0</button>
    <div id="comboBadge">&#10022; COMBO ACTIVE</div>
    <button id="endTurn" disabled>END TURN</button>
    <div id="deckForge" aria-hidden="true"><i></i><i></i><svg viewBox="0 0 32 32"><path d="M4 9h22c0 5-4 7-8 7v4c3 1 5 2 6 5H8c1-3 3-4 6-5v-4C8 16 5 13 4 9z"/></svg><b id="dfTitle"></b></div>
    <div id="forgeDropZone" aria-hidden="true">
      <div class="fdz-ico">&#9874;</div>
      <div class="fdz-title" id="fdzTitle">RO FORGE</div>
      <div class="fdz-sub" id="fdzSub">Drop to Refine (1 Mana)</div>
    </div>
    <div id="hand" class="docked"></div>

    <div id="topbar">
      <button id="muteBtn" class="icon-btn" title="Mute / unmute" aria-label="Mute"></button>
      <button id="bgmBtn" class="icon-btn" title="Toggle Fantasy BGM" aria-label="BGM"></button>
      <button id="fsBtn" class="icon-btn" title="Fullscreen" aria-label="Fullscreen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="#f0dcae" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg></button>
      <button id="langBtn" class="lang-pill-btn" type="button" title="Switch Language (English / ไทย)">EN</button>
      <button id="speedBtn" class="lang-pill-btn" type="button" title="Game speed">1x</button>
      <button id="timerBtn" class="lang-pill-btn" type="button" aria-label="Turn timer">&#9201;</button>
      <button id="fpsBtn" class="lang-pill-btn" type="button" title="Show FPS">FPS</button>
      <span id="elemWrap"><button id="elemBtn" class="lang-pill-btn" type="button" aria-label="Element chart">&#128293;&#128167;</button><span id="elemChart" role="tooltip"></span></span>
      <button id="autoBtn" class="auto-pill-btn" type="button" title="Toggle Auto-Play (Bot plays your turns for bug testing)"><span class="auto-dot"></span><span class="auto-lbl">AUTO</span></button>
      <button id="homeBtn" class="icon-btn" title="Change Class" aria-label="Menu"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="#f0dcae"/></svg></button>
      <span id="turnInfo"></span>
    </div>
    <div id="historyBar"></div>
    <div id="castBar-1" class="cast-bar"><div class="cast-label"></div><div class="cast-track"><div class="cast-fill"></div></div></div>
    <div id="castBar-0" class="cast-bar"><div class="cast-label"></div><div class="cast-track"><div class="cast-fill"></div></div></div>
    <div id="emoteWheel"></div>
    <div id="logPanel"><button id="logToggle" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h12v13.5a2.5 2.5 0 0 1-5 0V16H4v1.5A2.5 2.5 0 0 0 6.5 20h10M7 4a2.5 2.5 0 0 0-2.5 2.5V16M10 8.5h6M10 12h6"/></svg><span></span></button><div id="logHead"></div><ol id="log"></ol></div>
  </div>

  <canvas id="vfxGL" width="1600" height="900" aria-hidden="true"></canvas>
  <canvas id="vfxCanvas" width="1600" height="900"></canvas>
  <svg id="arrowLayer" viewBox="0 0 1600 900">
    <defs><linearGradient id="arrowFade" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#d3200f" stop-opacity="0"/><stop id="arrowFull" offset=".3" stop-color="#d3200f"/><stop offset="1" stop-color="#d3200f"/></linearGradient></defs>
    <path id="arrowRim" d=""/><path id="arrowPath" d=""/>
    <circle id="arrowTip" r="46" cx="-100" cy="-100"/>
    <path id="arrowHead" d="M0 0 L-52 -33 L-42 0 L-52 33 Z"/>
  </svg>
  <div id="skullLayer" aria-hidden="true"></div>
  <div id="elemHintLayer" aria-hidden="true"></div>
  <div id="elemBadgeLayer" aria-hidden="true"></div>
  <div id="plate" aria-hidden="true"><i class="pl-grey"></i><i class="pl-dark"></i><i class="pl-neg"></i></div>
  <div id="veil" aria-hidden="true"></div>
  <div id="fx"></div>
  <div id="drawLayer"></div>
  <div id="playLine" aria-hidden="true"><b></b></div>
  <div id="dragLayer"></div>
  <div id="preview"></div>
  <div id="deckTip"></div>
  <div id="reveal"></div>
  <div id="banner"></div>
  <div id="toast"></div>
  <div id="trapReveal">
    <div id="trBanner" class="tr-banner"></div>
    <div id="trCardWrap" class="tr-card-wrap"></div>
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
<div id="refineModal" class="overlay hidden">
  <div class="rf-box" id="rfBox">
    <div class="rf-titlebar">
      <span id="rfTitleTxt">&#9874; Refine</span>
      <div class="rf-title-right"><span id="rfLvTag" class="rf-lv-tag">Lv.3</span><button id="rfCloseBtn" class="rf-x-btn" title="Close">&times;</button></div>
    </div>
    <div id="rfFurnace" class="rf-stage">
      <div class="rf-top-hud">
        <div class="rf-rate-pill"><span id="rfRateLbl">Success</span> <span id="rfRatePct" class="pct">100%</span></div>
        <div id="rfRateMods" class="rf-rate-mods"></div>
      </div>
      <div id="rfBannerOk" class="rf-banner ok">SUCCESS</div>
      <div id="rfBannerFail" class="rf-banner fail">FAILED</div>
      <div class="rf-anvil-area">
        <div class="rf-anvil-wrap">
          <div id="rfAnvilSlot" class="rf-anvil-slot"></div>
          <div id="rfPlusBig" class="rf-plus-big">+0</div>
          <div class="rf-sparks"></div>
          <svg id="rfHammer" class="rf-hammer" viewBox="0 0 80 80" aria-hidden="true">
            <rect x="40" y="32" width="10" height="44" rx="4" fill="#92400e" stroke="#451a03" stroke-width="2.5" transform="rotate(-18 45 54)"/>
            <rect x="14" y="10" width="44" height="24" rx="5" fill="#94a3b8" stroke="#1e293b" stroke-width="3" transform="rotate(-18 36 22)"/>
            <rect x="16" y="12" width="40" height="7" rx="3" fill="#e2e8f0" opacity="0.7" transform="rotate(-18 36 22)"/>
          </svg>
        </div>
        <div class="rf-wpn-plate"><div id="rfWpnName" class="rf-wpn-name"></div><div id="rfWpnStats" class="rf-wpn-stats"></div></div>
      </div>
    </div>
    <div class="rf-footer">
      <div id="rfLevels" class="rf-levels"></div>
      <div class="rf-meta-strip"><span id="rfWarn" class="rf-safe-badge safe"></span><span id="rfBreak" class="rf-break-chip"></span><span id="rfManaLeft" class="rf-mana-chip"></span></div>
      <div class="rf-ore-grid">
        <button id="rfOreNormal" type="button" class="rf-ore-tile active"><span class="rf-ore-hex ore-normal"></span><span class="rf-ore-info"><span id="rfOreNormalName" class="rf-ore-name">Oridecon</span><span id="rfOreNormalCost" class="rf-ore-cost"></span></span></button>
        <button id="rfOreEnriched" type="button" class="rf-ore-tile"><span class="rf-ore-hex ore-enriched"></span><span class="rf-ore-info"><span id="rfOreEnrName" class="rf-ore-name">Enriched</span><span id="rfOreEnrCost" class="rf-ore-cost"></span></span></button>
      </div>
      <div class="rf-actions"><button id="rfForgeBtn" class="rf-btn forge"></button><button id="rfEquipBtn" class="rf-btn equip"></button></div>
    </div>
  </div>
</div>
<div id="clsModal"></div>`;
