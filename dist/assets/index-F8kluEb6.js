(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))i(s);new MutationObserver(s=>{for(const o of s)if(o.type==="childList")for(const r of o.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&i(r)}).observe(document,{childList:!0,subtree:!0});function t(s){const o={};return s.integrity&&(o.integrity=s.integrity),s.referrerPolicy&&(o.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?o.credentials="include":s.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function i(s){if(s.ep)return;s.ep=!0;const o=t(s);fetch(s.href,o)}})();class Rp{ctx=null;masterGain=null;lowPass=null;volume=.7;riserOsc=null;riserGain=null;slowMoActive=!1;ensureContext(){if(this.volume<=.001)return null;if(!this.ctx){const e=window.AudioContext||window.webkitAudioContext;if(!e)return null;this.ctx=new e,this.lowPass=this.ctx.createBiquadFilter(),this.lowPass.type="lowpass",this.lowPass.frequency.value=2e4,this.lowPass.Q.value=.8,this.masterGain=this.ctx.createGain(),this.masterGain.gain.value=this.volume,this.lowPass.connect(this.masterGain),this.masterGain.connect(this.ctx.destination)}return this.ctx.state==="suspended"&&this.ctx.resume().catch(()=>{}),this.ctx}getOutputNode(){return this.ensureContext(),this.lowPass??this.masterGain}unlock(){this.ensureContext()}setVolume(e){this.volume=Math.max(0,Math.min(1,e)),this.masterGain&&this.ctx&&this.masterGain.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.02)}setSlowMoAudio(e){if(this.slowMoActive===e||(this.slowMoActive=e,!this.ctx||!this.lowPass))return;const t=this.ctx.currentTime;this.lowPass.frequency.cancelScheduledValues(t),this.lowPass.frequency.setTargetAtTime(e?520:2e4,t,e?.04:.03)}updateSpikeChargeRiser(e,t,i){if(!e||this.volume<=.001){this.stopRiser();return}const s=this.ensureContext();if(!s||!this.masterGain)return;if(!this.riserOsc||!this.riserGain){const l=s.createOscillator(),u=s.createGain();l.type="triangle",l.frequency.value=210,u.gain.value=.001,l.connect(u).connect(this.masterGain),l.start(),this.riserOsc=l,this.riserGain=u}const o=s.currentTime,r=Math.max(0,Math.min(1,t)),a=200+r*520+(i?110:0),c=.055+r*.075+(i?.035:0);this.riserOsc.frequency.setTargetAtTime(a,o,.02),this.riserGain.gain.setTargetAtTime(c,o,.025)}stopRiser(){if(this.riserGain&&this.ctx)try{this.riserGain.gain.setTargetAtTime(1e-4,this.ctx.currentTime,.015)}catch{}if(this.riserOsc){const e=this.riserOsc;this.riserOsc=null,this.riserGain=null,setTimeout(()=>{try{e.stop(),e.disconnect()}catch{}},45)}}handleEvents(e,t="A"){for(const i of e)i.type==="touch"&&i.touch?this.playBallHit(i.touch.touchType,i.touch.grade,i.touch.power??i.intensity??.5,!!i.touch.goldBonus):i.type==="spike_timing"&&i.grade?this.playSpikeTimingLock(i.grade):i.type==="spike_miss"?this.playSpikeMiss():i.type==="whistle"?this.playWhistle(!1):i.type==="point"&&i.point?this.playPointScore(i.point.winner===t,i.point.reason==="ace"||i.point.reason==="block_point"):i.type==="dive"?this.playSandWhoosh():i.type==="net_hit"?this.playNetThud():i.type==="ground_bounce"?this.playGroundBounce(i.intensity??.5):(i.type==="set_over"||i.type==="match_over")&&this.playWhistle(!0)}playOptimisticSwing(){this.playTone(340,260,.04,.045,"sine")}playUiClick(){const e=this.ensureContext(),t=this.getOutputNode();if(!e||!t)return;const i=e.currentTime,s=e.createOscillator(),o=e.createGain();s.type="triangle",s.frequency.setValueAtTime(520,i),s.frequency.exponentialRampToValueAtTime(760,i+.045),o.gain.setValueAtTime(.12,i),o.gain.exponentialRampToValueAtTime(.001,i+.055),s.connect(o).connect(t),s.start(i),s.stop(i+.06)}playSpikeTimingLock(e){const t=this.ensureContext();if(!t||!this.masterGain)return;const i=t.currentTime,s=t.createOscillator(),o=t.createGain();s.type="sine",s.frequency.setValueAtTime(175,i),s.frequency.exponentialRampToValueAtTime(52,i+.22),o.gain.setValueAtTime(.28,i),o.gain.exponentialRampToValueAtTime(.001,i+.24),s.connect(o).connect(this.masterGain),s.start(i),s.stop(i+.25),e==="perfect"?this.playDirectTone(987.77,1318.5,.14,.14,"sine"):this.playDirectTone(659.25,783.99,.12,.1,"sine")}playSpikeMiss(){this.playNoiseBurst(.14,520,.14,!0),this.playTone(210,120,.12,.08,"sine")}playBallHit(e,t,i=.5,s=!1){const o=this.ensureContext(),r=this.getOutputNode();if(!o||!r)return;const a=o.currentTime,c=e==="spike"||e==="serve_jump",l=c||e==="block",u=c?.55+Math.max(0,Math.min(1,i))*.95:1,d=o.createOscillator(),h=o.createGain(),f=c?195+i*75:l?210:e==="set"||e==="tip"?310:250,p=c?44:l?62:105;d.type=l?"triangle":"sine",d.frequency.setValueAtTime(f,a),d.frequency.exponentialRampToValueAtTime(p,a+(l?.16:.09));const y=Math.min(.68,(l?.42:e==="set"?.2:.3)*u);h.gain.setValueAtTime(y,a),h.gain.exponentialRampToValueAtTime(.001,a+(l?.18:.1)),d.connect(h).connect(c&&this.masterGain?this.masterGain:r),d.start(a),d.stop(a+.19),(l||e==="bump"||e==="serve_underhand")&&this.playNoiseBurst(l?.08:.035,c?1600+i*1200:l?1800:1100,Math.min(.5,(l?.28:.12)*u)),s?(this.playDirectTone(880,1318.5,.16,.15,"sine",0),this.playDirectTone(1174.66,1760,.18,.13,"triangle",.04)):t==="perfect"?this.playTone(880,1174.66,.11,.12,"sine"):t==="good"?this.playTone(587.33,659.25,.08,.06,"sine"):this.playTone(220,155,.13,.1,"sawtooth")}playWhistle(e){const t=this.ensureContext(),i=this.getOutputNode();if(!t||!i)return;const s=t.currentTime,o=(r,a)=>{const c=t.createOscillator(),l=t.createOscillator(),u=t.createGain(),d=t.createGain();c.type="sine",c.frequency.setValueAtTime(2850,r),l.frequency.value=34,u.gain.value=110,l.connect(u).connect(c.frequency),d.gain.setValueAtTime(.001,r),d.gain.linearRampToValueAtTime(.14,r+.02),d.gain.setValueAtTime(.13,r+a-.04),d.gain.exponentialRampToValueAtTime(.001,r+a),c.connect(d).connect(i),c.start(r),l.start(r),c.stop(r+a+.01),l.stop(r+a+.01)};e?(o(s,.18),o(s+.24,.42)):o(s,.2)}playPointScore(e,t){this.ensureContext()&&(this.playNoiseBurst(t?.75:.45,t?950:750,t?.14:.08,!0),e?(this.playTone(523.25,523.25,.12,.11,"triangle",0),this.playTone(659.25,659.25,.12,.11,"triangle",.09),this.playTone(783.99,1046.5,.24,.13,"triangle",.18)):(this.playTone(392,349.23,.14,.09,"triangle",0),this.playTone(311.13,261.63,.24,.09,"triangle",.13)))}playSandWhoosh(){this.playNoiseBurst(.22,650,.15,!0)}playNetThud(){this.playTone(140,75,.1,.15,"triangle")}playGroundBounce(e){this.playTone(135,60,.09,.18*e,"sine"),this.playNoiseBurst(.05,500,.09*e)}playDirectTone(e,t,i,s,o,r=0){const a=this.ensureContext();if(!a||!this.masterGain)return;const c=a.currentTime+r,l=a.createOscillator(),u=a.createGain();l.type=o,l.frequency.setValueAtTime(e,c),l.frequency.exponentialRampToValueAtTime(Math.max(20,t),c+i),u.gain.setValueAtTime(s,c),u.gain.exponentialRampToValueAtTime(.001,c+i),l.connect(u).connect(this.masterGain),l.start(c),l.stop(c+i+.01)}playTone(e,t,i,s,o,r=0){const a=this.ensureContext(),c=this.getOutputNode();if(!a||!c)return;const l=a.currentTime+r,u=a.createOscillator(),d=a.createGain();u.type=o,u.frequency.setValueAtTime(e,l),u.frequency.exponentialRampToValueAtTime(Math.max(20,t),l+i),d.gain.setValueAtTime(s,l),d.gain.exponentialRampToValueAtTime(.001,l+i),u.connect(d).connect(c),u.start(l),u.stop(l+i+.01)}playNoiseBurst(e,t,i,s=!1){const o=this.ensureContext(),r=this.getOutputNode();if(!o||!r)return;const a=Math.max(1,Math.floor(o.sampleRate*e)),c=o.createBuffer(1,a,o.sampleRate),l=c.getChannelData(0);for(let p=0;p<a;p++)l[p]=Math.random()*2-1;const u=o.createBufferSource();u.buffer=c;const d=o.createBiquadFilter();d.type="bandpass",d.frequency.value=t,d.Q.value=s?.9:1.5;const h=o.createGain(),f=o.currentTime;s?(h.gain.setValueAtTime(.001,f),h.gain.linearRampToValueAtTime(i,f+e*.22),h.gain.exponentialRampToValueAtTime(.001,f+e)):(h.gain.setValueAtTime(i,f),h.gain.exponentialRampToValueAtTime(.001,f+e)),u.connect(d).connect(h).connect(r),u.start(f)}}const I={tickRate:60,slowMoScale:.35,court:{halfWidth:4.5,halfLength:9,netHeight:2.43,netBottomHeight:1.43,netThickness:.14,postOffset:.65,antennaHeightAboveNet:.8,antennaRadius:.03,bleacherWallX:-10.8,playableMarginX:5.8,playableMarginZ:6.8,serveLineZ:9.35,serveZoneExtraX:1.6,serveZoneDepth:4.5,attackZoneZ:3.3},ball:{radius:.24,gravity:12.8,airDrag:.055,groundRestitution:.56,groundFriction:.72,netRestitution:.32,netTopTapeHeight:.18,netTopBounceUp:2.6,maxSpeed:36,minBounceSpeed:.4,predictionMaxTime:5,predictionStepDt:1/60},player:{radius:.45,height:1.85,maxSpeed:7.4,acceleration:44,deceleration:38,airControlFactor:.32,jumpVelocity:8.15,gravity:22,diveSpeed:12.2,diveDuration:.32,diveRecovery:.46,diveCooldown:.95,touchActionCooldown:.22,inputBufferSec:.14,netClearanceZ:.52},touch:{groundReach:1.78,airReach:2.2,diveReach:2.45,minHeightGround:.05,maxHeightGround:2.6,minHeightAir:1.4,maxHeightAir:4.3,blockNetDist:1.45,blockHalfWidth:.85,blockMinY:1.95,blockDepth:.75,timing:{perfectMaxError:.38,goodMaxError:.74},bump:{idealHeight:1.05,targetY:2.2,flightTimePerfect:1.38,flightTimeGood:1.28,flightTimeBad:1.05,badSpread:2.3,goodSpread:.65},set:{idealHeight:1.75,targetNetZ:1.35,minNetZ:.85,maxOwnZ:7.4,chargeRate:1.35,minPower:.08,maxPower:1,releaseBufferSec:.24,minFlightTime:.68,maxFlightTime:2.05,minTargetY:2.55,maxTargetY:4.15,minUpwardVy:5.2,maxUpwardVy:13.8,badSpread:1.5,goodSpread:.4},spike:{idealHeightOffset:.65,attackSphereRadius:2.35,attackNetZoneZ:4,spikePerfectWindow:.08,spikeGoodWindow:.15,spikeSlowMoDuration:1,spikeNoSlowMoDuration:.4,spikeSlowMoTimeScale:.5,postSpikeSlowMoDuration:.45,postSpikeSlowMoTimeScale:.5,spikeSlowMoTransition:.08,spikeMinSpeed:13.5,spikeMaxSpeed:29.5,spikeGoldZoneStart:.75,spikeGoldZoneEnd:.9,spikeGoldSpeedBonus:1.12,spikeBadDeviation:2.6,botSpikesTriggerSlowMo:!1,speedPerfect:22.5,speedGood:18.8,speedBad:13.5,badSpread:2.5,goodSpread:.75},tip:{flightTimePerfect:.82,flightTimeGood:.92,flightTimeBad:1.05,targetNetZ:2.1}},serve:{chargeRate:1.15,minPower:.35,maxPower:1,sweetSpotCenter:.78,sweetSpotPerfectHalf:.11,sweetSpotGoodHalf:.24,underhandFlightBase:1.55,tossChargeRate:.95,tossMinHeightLevel:.08,tossMaxHeightLevel:1,tossMinPeakY:2.85,tossMaxPeakY:7.35,tossMinZFromNet:7.6,serveSpikeMinSpeed:15,serveSpikeMaxSpeed:30.5,jumpServeSpeedPerfect:24.5,jumpServeSpeedGood:19.5,jumpServeSpeedBad:14,serveShotClockSec:8,serveTimeoutSec:8},rules:{maxTouchesPerTeam:3,pointCelebrateDuration:1.85,defaultTeamSize:3,defaultPointsPerSet:15,defaultBestOf:3,baselineFootFaultMargin:.06,firstTouchMultiContactWindowSec:.28,hardDefenseBallSpeed:13.5,maxCarryContactSec:.28,carryContactRadius:.92,assistedTeammateDist:.42,assistedPostDist:.72,screeningClusterDist:1.15,screeningSightlineWidth:1.25},ai:{easy:{reactionDelaySec:.32,speedMultiplier:.78,perfectChance:.18,goodChance:.54,aimJitter:2.1,blockChance:.25,diveChance:.18,jumpServeChance:.1,errorRate:.18},medium:{reactionDelaySec:.16,speedMultiplier:.92,perfectChance:.44,goodChance:.44,aimJitter:1.05,blockChance:.58,diveChance:.48,jumpServeChance:.42,errorRate:.08},hard:{reactionDelaySec:.06,speedMultiplier:1,perfectChance:.72,goodChance:.24,aimJitter:.4,blockChance:.84,diveChance:.78,jumpServeChance:.72,errorRate:.025}},camera:{followDistance:8.8,minBackZ:13.2,followHeight:6.4,smoothSpeed:6,ballBiasX:.22,ballBiasY:.16,fov:66},net:{protocolVersion:1,defaultServerPort:8080,snapshotRateHz:25,interpDelayMs:100,redundantInputs:3,maxBallExtrapSnapshots:1,reconcileIgnoreError:.04,reconcileSmoothFactor:.28,reconcileSnapThreshold:2.2,clientPingIntervalMs:2e3,reconnectBaseMs:500,reconnectMaxMs:8e3,maxMessageBytes:4096}};class Lp{rafId=null;lastTimeMs=0;accumulator=0;running=!1;paused=!1;debugSlowMo=!1;targetDynamicScale=1;currentDynamicScale=1;frameCount=0;fpsTimer=0;fps=60;fixedDt=1/I.tickRate;onFixedUpdate;onRender;constructor(e,t){this.onFixedUpdate=e,this.onRender=t}start(){this.running||(this.running=!0,this.lastTimeMs=performance.now(),this.accumulator=0,this.rafId=requestAnimationFrame(this.loop))}stop(){this.running=!1,this.rafId!==null&&(cancelAnimationFrame(this.rafId),this.rafId=null)}setPaused(e){this.paused=e,this.accumulator=0}isPaused(){return this.paused}setSlowMo(e){this.debugSlowMo=e}isSlowMo(){return this.debugSlowMo}toggleSlowMo(){return this.debugSlowMo=!this.debugSlowMo,this.debugSlowMo}setDynamicTimeScale(e){this.targetDynamicScale=Math.max(.05,Math.min(1,e))}resetDynamicTimeScale(){this.targetDynamicScale=1,this.currentDynamicScale=1}getEffectiveTimeScale(){const e=this.debugSlowMo?I.slowMoScale:1;return this.currentDynamicScale*e}loop=e=>{if(!this.running)return;this.rafId=requestAnimationFrame(this.loop);const t=Math.min(.1,Math.max(0,(e-this.lastTimeMs)/1e3));if(this.lastTimeMs=e,this.frameCount++,this.fpsTimer+=t,this.fpsTimer>=.5&&(this.fps=Math.round(this.frameCount/this.fpsTimer),this.frameCount=0,this.fpsTimer=0),!this.paused){const s=Math.max(.01,I.touch.spike.spikeSlowMoTransition),o=t/s,r=this.targetDynamicScale-this.currentDynamicScale;Math.abs(r)<=o?this.currentDynamicScale=this.targetDynamicScale:this.currentDynamicScale+=Math.sign(r)*o,this.accumulator+=t;let a=0;for(;this.accumulator>=this.fixedDt&&a<5;){const c=this.getEffectiveTimeScale();this.onFixedUpdate(this.fixedDt*c,this.fixedDt),this.accumulator-=this.fixedDt,a++}a>=5&&(this.accumulator=0)}const i=this.accumulator/this.fixedDt;this.onRender(i,t,this.getEffectiveTimeScale())}}function Sn(){return{moveX:0,moveZ:0,jump:!1,dive:!1,primaryAction:!1,primaryHeld:!1,secondaryAction:!1,secondaryHeld:!1,aimX:0,aimDepth:.35,setTargetX:0,setTargetZ:.12}}const Ls=["body","face","hair","top","bottom","shoes","accessories"];function ke(n=0,e=0,t=0){return{x:n,y:e,z:t}}function Is(n){return{x:n.x,y:n.y,z:n.z}}function Wo(n){return Math.hypot(n.x,n.y,n.z)}function Tl(n,e){return Math.hypot(n.x-e.x,n.y-e.y,n.z-e.z)}function Zn(n,e){return Math.hypot(n.x-e.x,n.z-e.z)}function Z(n,e,t){return Math.max(e,Math.min(t,n))}function Rt(n,e,t){return n+(e-n)*t}function qn(n,e,t,i,s=.055){const o=Math.max(.22,t),r=1+s*o*.5,a=(e.x-n.x)/o*r,c=(e.z-n.z)/o*r,l=(e.y-n.y+.5*i*o*o)/o*(1+s*o*.22);return{x:a,y:l,z:c}}function sn(n){return n>=0?1:-1}function Ns(n,e){const{halfWidth:t,halfLength:i}=I.court,s=I.ball.radius*.55;return Math.abs(n)<=t+s&&Math.abs(e)<=i+s}function Ai(n,e,t){const{ball:i,court:s}=I,o=n.x,r=n.y,a=n.z,c=sn(a);e.y-=i.gravity*t;const l=Math.max(0,1-i.airDrag*t);e.x*=l,e.y*=l,e.z*=l;const u=Wo(e);if(u>i.maxSpeed){const M=i.maxSpeed/u;e.x*=M,e.y*=M,e.z*=M}n.x+=e.x*t,n.y+=e.y*t,n.z+=e.z*t;let d=!1,h=!1,f=!1,p=!1,y=!1,g=!1;const m=s.halfWidth+s.postOffset,_=s.netThickness*.5+i.radius,b=a>0&&n.z<=0||a<0&&n.z>=0;let v=n.x,w=n.y;if(b&&Math.abs(n.z-a)>1e-6){const M=Math.abs(a)/Math.abs(n.z-a);v=o+(n.x-o)*M,w=r+(n.y-r)*M}if(b){const M=s.netHeight+s.antennaHeightAboveNet,R=Math.abs(v+s.halfWidth),N=Math.abs(v-s.halfWidth),k=w>=s.netBottomHeight&&w<=M+i.radius&&(R<=s.antennaRadius+i.radius||N<=s.antennaRadius+i.radius),V=Math.abs(v)>=s.halfWidth;(k||V)&&(p=!0)}else if(Math.abs(n.z)<i.radius+s.antennaRadius){const M=s.netHeight+s.antennaHeightAboveNet;n.y>=s.netHeight&&n.y<=M+i.radius&&(Math.hypot(n.x+s.halfWidth,n.z)<=s.antennaRadius+i.radius||Math.hypot(n.x-s.halfWidth,n.z)<=s.antennaRadius+i.radius)&&(p=!0)}if(Math.abs(n.x)<=m+i.radius&&(Math.abs(n.z)<_||b)){const M=s.halfWidth+s.postOffset,R=Math.hypot(n.x+M,n.z),N=Math.hypot(n.x-M,n.z),k=.09+i.radius;if(n.y<=s.netHeight+.25&&(R<k||N<k)){const V=R<k?-1:1,$=n.x-V*M,z=n.z,O=Math.max(1e-4,Math.hypot($,z)),W=$/O,le=z/O;n.x=V*M+W*k,n.z=le*k;const ae=e.x*W+e.z*le;ae<0&&(e.x-=1.65*ae*W,e.z-=1.65*ae*le),d=!0,f=!0}else if(Math.abs(n.x)<=m){const V=s.netHeight-i.netTopTapeHeight,$=s.netHeight+i.radius*.85;if(n.y>=V&&n.y<=$)d=!0,h=!0,n.y=s.netHeight+i.radius*.88,e.y=Math.max(e.y*.35+i.netTopBounceUp,i.netTopBounceUp*.8),e.z*=.48,e.x*=.76;else if(n.y<V&&n.y>=s.netBottomHeight-i.radius){d=!0;const z=a>=0?1:-1;n.z=z*_,e.z=-Math.abs(e.z)*i.netRestitution*-z,e.z*z<.8&&(e.z=z*Math.max(.9,Math.abs(e.z)*i.netRestitution)),e.x*=.48,e.y=Math.min(e.y*.35,1.4)}}}n.x<=s.bleacherWallX+i.radius&&Math.abs(n.z)<=10.5&&n.y<=4.8&&(y=!0),n.y<=i.radius&&(n.y=i.radius,g=!0,Math.abs(e.y)>i.minBounceSpeed?e.y=Math.abs(e.y)*i.groundRestitution:e.y=0,e.x*=i.groundFriction,e.z*=i.groundFriction);const x=s.halfWidth+s.playableMarginX+6,E=s.halfLength+s.playableMarginZ+6;(Math.abs(n.x)>=x||Math.abs(n.z)>=E)&&(y=!0),n.x=Z(n.x,-x,x),n.z=Z(n.z,-E,E);const A=sn(n.z),S=(!d||h)&&!f&&!p&&c!==A&&n.y>=s.netHeight-i.netTopTapeHeight;return{hitGround:g,hitNet:d,hitNetTopTape:h,hitPost:f,hitAntennaOrOutside:p,hitExternalObject:y,crossedNet:S,previousSide:c,currentSide:A}}function ft(n){const{predictionMaxTime:e,predictionStepDt:t,radius:i}=I.ball,s=Is(n.position),o=Is(n.velocity),r=[Is(s)];let a=0,c=!1,l=0;if(!n.inPlay&&s.y<=i+.05&&Wo(o)<.2)return{willLand:!1,landingPos:{x:s.x,y:0,z:s.z},timeToLand:0,landingSide:sn(s.z),inBounds:Ns(s.x,s.z),hitsNet:!1,points:r};for(;a<e;){const u=Ai(s,o,t);if(a+=t,l++,u.hitNet&&(c=!0),(l%3===0||u.hitGround)&&r.push(Is(s)),u.hitGround)return{willLand:!0,landingPos:{x:s.x,y:0,z:s.z},timeToLand:a,landingSide:sn(s.z),inBounds:Ns(s.x,s.z),hitsNet:c,points:r}}return{willLand:!1,landingPos:{x:s.x,y:0,z:s.z},timeToLand:e,landingSide:sn(s.z),inBounds:Ns(s.x,s.z),hitsNet:c,points:r}}function cu(n,e){const t=I.ball.predictionStepDt,i=Is(n.position),s=Is(n.velocity),o=Math.max(0,Math.round(e/t));for(let r=0;r<o&&!Ai(i,s,t).hitGround;r++);return i}function Lo(n,e,t,i){const s=I.player,o=I.court,{courtSide:r,speedMultiplier:a=1,restrictBehindBaseline:c=!1,freezeMovement:l=!1}=i;let u=!1,d=!1;n.touchCooldown=Math.max(0,n.touchCooldown-t),n.diveCooldownTimer=Math.max(0,n.diveCooldownTimer-t),n.actionAnimTimer=Math.max(0,n.actionAnimTimer-t),e.primaryAction?n.primaryBufferTimer=s.inputBufferSec:n.primaryBufferTimer=Math.max(0,n.primaryBufferTimer-t);const h=I.touch.set,f=Z(e.setTargetX*r*(o.halfWidth-.4),-4.1,o.halfWidth-.4),p=r*(h.minNetZ+Z(e.setTargetZ,0,1)*(h.maxOwnZ-h.minNetZ));n.setAimTarget={x:f,y:.04,z:p},n.isGrounded&&!c&&!l?e.secondaryHeld?(n.setCharging?(n.setCharge+=n.setChargeDir*h.chargeRate*t,n.setCharge>=h.maxPower?(n.setCharge=h.maxPower,n.setChargeDir=-1):n.setCharge<=h.minPower&&(n.setCharge=h.minPower,n.setChargeDir=1)):(n.setCharging=!0,n.setCharge=h.minPower,n.setChargeDir=1),n.secondaryBufferTimer=Math.max(0,n.secondaryBufferTimer-t)):n.setCharging?(n.releasedSetPower=Z(n.setCharge,h.minPower,h.maxPower),n.secondaryBufferTimer=h.releaseBufferSec,n.setCharging=!1,n.setCharge=0,n.setChargeDir=1):e.secondaryAction?(n.releasedSetPower=h.minPower,n.secondaryBufferTimer=s.inputBufferSec):n.secondaryBufferTimer=Math.max(0,n.secondaryBufferTimer-t):(n.setCharging=!1,n.setCharge=0,n.setChargeDir=1,e.secondaryAction?n.secondaryBufferTimer=s.inputBufferSec:n.secondaryBufferTimer=Math.max(0,n.secondaryBufferTimer-t));let y=e.moveX*r,g=-e.moveZ*r;const m=Math.hypot(y,g);if(m>1&&(y/=m,g/=m),l&&(y=0,g=0),n.diveRecoveryTimer>0){n.diveRecoveryTimer=Math.max(0,n.diveRecoveryTimer-t);const x=s.deceleration*.85*t,E=Math.hypot(n.velocity.x,n.velocity.z);if(E<=x)n.velocity.x=0,n.velocity.z=0;else{const A=(E-x)/E;n.velocity.x*=A,n.velocity.z*=A}}else if(n.diveTimer>0){n.diveTimer=Math.max(0,n.diveTimer-t);const x=1-n.diveTimer/s.diveDuration,E=s.diveSpeed*(1-x*.45);n.velocity.x=n.diveDirX*E,n.velocity.z=n.diveDirZ*E,n.diveTimer===0&&(n.diveRecoveryTimer=s.diveRecovery)}else if(!l&&!c&&e.dive&&n.isGrounded&&n.diveCooldownTimer<=0){let x=y,E=g;if(Math.hypot(x,E)<.15)x=0,E=-r;else{const A=Math.hypot(x,E);x/=A,E/=A}n.diveDirX=x,n.diveDirZ=E,n.diveTimer=s.diveDuration,n.diveCooldownTimer=s.diveCooldown,n.lastAction="dive",n.actionAnimTimer=s.diveDuration+s.diveRecovery*.6,n.facingYaw=Math.atan2(x,E),u=!0}else{const x=s.maxSpeed*a,E=y*x,A=g*x,S=n.isGrounded?1:s.airControlFactor,M=(m>.05?s.acceleration:s.deceleration)*S,R=E-n.velocity.x,N=A-n.velocity.z,k=Math.hypot(R,N),V=M*t;k<=V?(n.velocity.x=E,n.velocity.z=A):k>1e-6&&(n.velocity.x+=R/k*V,n.velocity.z+=N/k*V),!l&&e.jump&&n.isGrounded&&(n.velocity.y=s.jumpVelocity,n.isGrounded=!1,d=!0)}n.isGrounded||(n.velocity.y-=s.gravity*t),n.position.x+=n.velocity.x*t,n.position.y+=n.velocity.y*t,n.position.z+=n.velocity.z*t,n.position.y<=0&&(n.position.y=0,n.velocity.y=0,n.isGrounded=!0);const _=o.halfWidth+o.playableMarginX,b=o.halfLength+o.playableMarginZ;if(c){const x=o.halfWidth+o.serveZoneExtraX;n.position.x=Z(n.position.x,-x,x);const E=o.serveLineZ,A=o.serveLineZ+o.serveZoneDepth;r===1?n.position.z=Z(n.position.z,E,A):n.position.z=Z(n.position.z,-A,-E)}else n.position.x=Z(n.position.x,-_,_),r===1?n.position.z=Z(n.position.z,s.netClearanceZ,b):n.position.z=Z(n.position.z,-b,-.52);const v=Math.hypot(n.velocity.x,n.velocity.z),w=r===1?Math.PI:0;if(n.diveTimer>0)n.facingYaw=Math.atan2(n.diveDirX,n.diveDirZ);else if(v>.8&&n.isGrounded){const x=Math.atan2(n.velocity.x,n.velocity.z);n.facingYaw=lu(n.facingYaw,x,Math.min(1,t*12))}else n.facingYaw=lu(n.facingYaw,w,Math.min(1,t*10));return n.isBlocking=!n.isGrounded&&Math.abs(n.position.z)<=I.touch.blockNetDist&&n.position.y>=.42,{startedDive:u,startedJump:d}}function lu(n,e,t){let i=e-n;for(;i>Math.PI;)i-=Math.PI*2;for(;i<-Math.PI;)i+=Math.PI*2;return n+i*t}function Rn(n){const e=Math.sin(n*12.9898+78.233)*43758.5453;return(e-Math.floor(e))*2-1}function xd(n){const{perfectMaxError:e,goodMaxError:t}=I.touch.timing;return n<=e?"perfect":n<=t?"good":"bad"}function Ip(n,e,t,i){if(!n.isBlocking||n.touchCooldown>0||t.lastTouchedByTeam===n.team)return null;const s=I.touch;if(!(t.velocity.z*e>.4))return null;const r=Math.abs(t.position.x-n.position.x),a=Math.abs(t.position.z-n.position.z),c=Math.abs(t.position.z)<=1.05&&t.position.z*e>=-.45,l=n.position.y+I.player.height+.72,u=Math.max(s.blockMinY,n.position.y+1.35);if(r<=s.blockHalfWidth&&(a<=s.blockDepth||c)&&t.position.y>=u&&t.position.y<=l){const d=Z(r/s.blockHalfWidth,0,1),h=l-.35,f=Z(Math.abs(t.position.y-h)/.9,0,1),p=Z(d*.6+f*.4,0,1),y=xd(p),g=e===1?-1:1,m=Rn(i+t.position.x*17),_=Wo(t.velocity);if(_>=23.5){const E=Z((_-22)/14,.14,.52)*(y==="perfect"?.35:1);if((Rn(i*3.7+_*7.1)+1)*.5<E){const S=m>=0?1:-1,M=S*(I.court.halfWidth+2.6+Math.abs(m)*1.4),R=e*(2.5+Math.abs(m)*2.5),N=qn(t.position,{x:M,y:.24,z:R},.95,I.ball.gravity,I.ball.airDrag);return N.y=Math.max(N.y,4.8),{touched:!0,touchType:"block",grade:"bad",errorRatio:.9,newVelocity:N,newSpin:{x:e*5,y:S*10,z:0},tooledBlock:!0}}}const b=Z(t.position.x+m*(y==="perfect"?.85:1.9),-4.5+.6,I.court.halfWidth-.6),v=g*(y==="perfect"?1.85+Math.abs(m)*1.1:3.6+Math.abs(m)*1.8),w=y==="perfect"?.34:y==="good"?.56:.85,x=qn(t.position,{x:b,y:.24,z:v},w,I.ball.gravity,I.ball.airDrag);return y!=="bad"&&t.position.y<I.court.netHeight+.25&&(x.y=Math.max(x.y,2.8)),{touched:!0,touchType:"block",grade:y,errorRatio:p,newVelocity:x,newSpin:{x:g*8,y:m*3,z:0}}}return null}function Pa(n,e,t){if(e<=2)return!0;const i=(t%e+e)%e;return e===3?n!==i:n!==i&&n!==(i+1)%4}function uu(n,e,t,i,s,o){if(!n.isBlocking||n.touchCooldown>0||t.lastTouchedByTeam===n.team||t.position.z*e>=-.1)return!1;const r=I.touch,a=Math.abs(t.position.x-n.position.x),c=Math.abs(t.position.z-n.position.z),l=n.position.y+I.player.height+.72,u=Math.max(r.blockMinY,n.position.y+1.35);return a<=r.blockHalfWidth&&c<=r.blockDepth+.55&&Math.abs(t.position.z)<=.68&&t.position.y>=u&&t.position.y<=l?!!(s&&s.team!==n.team||!(t.velocity.z*e>.4)&&(i.some(p=>p.team!==n.team&&Zn(p.position,t.position)<=2.8&&p.touchCooldown<=.1)||o<I.rules.maxTouchesPerTeam)):!1}function oo(n,e){if(n.isGrounded||n.position.y<=.25)return null;const t=I.court,i=I.rules,s=t.halfWidth+t.postOffset;if(Math.abs(n.position.z)<.3||Math.abs(n.position.z)<i.assistedPostDist&&(Math.hypot(n.position.x+s,n.position.z)<i.assistedPostDist||Math.hypot(n.position.x-s,n.position.z)<i.assistedPostDist))return"structure";for(const o of e)if(!(o.team!==n.team||o.id===n.id)&&Zn(n.position,o.position)<i.assistedTeammateDist&&n.position.y>o.position.y+.25)return"teammate";return null}function Dp(n,e,t,i,s,o){const r=s-t,a=o-i,c=r*r+a*a;if(c<1e-6)return Math.hypot(n-t,e-i);const l=Z(((n-t)*r+(e-i)*a)/c,0,1);return Math.hypot(n-(t+r*l),e-(i+a*l))}function sr(n,e,t,i){const s=I.rules,o=[];for(const r of i){if(r.team!==n.team||r.id===n.id)continue;const a=r.position.z*e,c=n.position.z*e;if(a<.35||a>=c-.5)continue;if(Dp(r.position.x,r.position.z,n.position.x,n.position.z,t.x,t.z)<=s.screeningSightlineWidth){if(!r.isGrounded||r.isBlocking||r.lastAction==="set"&&r.actionAnimTimer>0)return!0;o.push(r)}}for(let r=0;r<o.length;r++)for(let a=r+1;a<o.length;a++)if(Zn(o[r].position,o[a].position)<=s.screeningClusterDist)return!0;return!1}function Sd(n,e,t,i,s,o,r,a,c=!1){if(n.touchCooldown>0)return null;const l=n.diveTimer>0,u=n.primaryBufferTimer>0,d=n.secondaryBufferTimer>0;if(!u&&!d&&!l)return null;const h=I.touch,f=I.court,p=I.ball,y=l?h.diveReach:n.isGrounded?h.groundReach:h.airReach,g=n.isGrounded?h.minHeightGround:Math.max(h.minHeightAir,n.position.y+.55),m=l?2.25:n.isGrounded?h.maxHeightGround:Math.min(h.maxHeightAir,n.position.y+I.player.height+.95),_=Zn(n.position,i.position);if(_>y||i.position.y<g||i.position.y>m)return null;let b;c?b="serve_jump":n.isGrounded?l?b="bump":r===1||o>=2?b=d?"tip":"bump":d||o===1?b="set":b="bump":b=d&&!u?"tip":"spike";let v=h.bump.idealHeight;b==="set"?v=h.set.idealHeight:(b==="spike"||b==="serve_jump"||b==="tip")&&(v=n.position.y+I.player.height+h.spike.idealHeightOffset);const w=Z(_/y,0,1),x=Z(Math.abs(i.position.y-v)/1.35,0,1),E=l?.16:0,A=Z(w*.58+x*.42+E,0,1),S=xd(A),M=t===1?-1:1,R=Rn(a*1.7+n.position.x*13),N=Rn(a*2.3+i.position.z*19),k=Z(e.aimX*t*(f.halfWidth-.55),-4.05,f.halfWidth-.45),V=Z((e.aimDepth+1)*.5,.15,.95),$=M*(1.8+V*(f.halfLength-2.3)),z=s.filter(le=>le.id!==n.id);let O,W={x:0,y:0,z:0};if(b==="serve_jump"){const le=S==="perfect"?.25:S==="good"?.9:2.3,ae={x:k+R*le,y:p.radius,z:M*Z(5.2+V*3.5+N*le,2.5,f.halfLength+(S==="bad"?1.8:-.4))},ge=S==="perfect"?I.serve.jumpServeSpeedPerfect:S==="good"?I.serve.jumpServeSpeedGood:I.serve.jumpServeSpeedBad;O=Fs(i.position,ae,ge,M,S==="bad"?2.25:f.netHeight+.28),W={x:M*14,y:R*4,z:0}}else if(b==="spike"){const le=S==="perfect"?.22:S==="good"?h.spike.goodSpread:h.spike.badSpread,ge=Math.abs(i.position.z)<3?2.2:4.2,Fe=Z(ge+V*(f.halfLength-ge-.45)+N*le,1.7,f.halfLength+(S==="bad"?2.1:-.35)),je={x:Z(k+R*le,-(f.halfWidth+(S==="bad"?1.6:-.35)),f.halfWidth+(S==="bad"?1.6:-.35)),y:p.radius,z:M*Fe},ee=S==="perfect"?h.spike.speedPerfect:S==="good"?h.spike.speedGood:h.spike.speedBad,ue=S==="bad"?f.netHeight-.15:f.netHeight+.24;O=Fs(i.position,je,ee,M,ue),W={x:M*16,y:R*5,z:0}}else if(b==="tip"){const le=S==="perfect"?.28:S==="good"?.75:1.75,ae={x:Z(k+R*le,-4.5+.4,f.halfWidth-.4),y:p.radius,z:M*Z(h.tip.targetNetZ+V*2.6+N*le,1.3,f.halfLength-.6)},ge=S==="perfect"?h.tip.flightTimePerfect:S==="good"?h.tip.flightTimeGood:h.tip.flightTimeBad;O=xc(i.position,ae,ge,f.netHeight+(S==="bad"?.1:.75)),W={x:M*4,y:0,z:0}}else if(b==="set"){const le=S==="perfect"?.12:S==="good"?h.set.goodSpread:h.set.badSpread,ae=Z(n.setAimTarget.x+R*le,-4.5+.35,f.halfWidth-.35),ge=Z(Math.abs(n.setAimTarget.z)+N*(le*.5),h.set.minNetZ,h.set.maxOwnZ),Fe=t*ge;let je;if(d)je=Z(n.releasedSetPower,h.set.minPower,h.set.maxPower);else{const He=Math.hypot(ae-i.position.x,Fe-i.position.z);je=Z(.18+He/8.5*.72,h.set.minPower,h.set.maxPower)}const ue=Z(je*(S==="bad"?.85:1),h.set.minPower,h.set.maxPower),Ee=h.set.minFlightTime+(h.set.maxFlightTime-h.set.minFlightTime)*ue,ve=h.set.minTargetY+(h.set.maxTargetY-h.set.minTargetY)*ue,Ie={x:ae,y:ve,z:Fe};O=qn(i.position,Ie,Ee,p.gravity,p.airDrag);const nt=h.set.minUpwardVy+(h.set.maxUpwardVy-h.set.minUpwardVy)*ue*.65;O.y=Z(Math.max(O.y,nt),h.set.minUpwardVy*.7,h.set.maxUpwardVy),W={x:-t*(1.8+ue*2.5),y:0,z:0}}else if(r===1||o>=2){const ae=S==="perfect"?.35:S==="good"?.95:2.2,ge={x:Z(k+R*ae,-(f.halfWidth+(S==="bad"?1.5:-.45)),f.halfWidth+(S==="bad"?1.5:-.45)),y:p.radius,z:M*Z(Math.abs($)+N*ae,2,f.halfLength+(S==="bad"?1.6:-.5))},Fe=S==="perfect"?1.12:S==="good"?1.24:1.38;O=xc(i.position,ge,Fe,f.netHeight+(S==="bad"?.12:.85)),W={x:M*5,y:R*2,z:0}}else{const ae=kp(z,t,0),ge=S==="perfect"?.25:S==="good"?h.bump.goodSpread:h.bump.badSpread,Fe=Z((ae?ae.position.x*.55:0)+R*ge,-4.5+.7,f.halfWidth-.7),je=t*Z((ae?Math.abs(ae.position.z)*.6+.9:2.3)+N*ge*.6,1.1,4.6),ee=S==="perfect"?h.bump.flightTimePerfect:S==="good"?h.bump.flightTimeGood:h.bump.flightTimeBad;O=qn(i.position,{x:Fe,y:h.bump.targetY,z:je},ee,p.gravity,p.airDrag),O.y=Math.max(O.y,S==="bad"?6.8:8.8),W={x:-t*3,y:R*2,z:0}}return{touched:!0,touchType:b,grade:S,errorRatio:A,newVelocity:O,newSpin:W}}function ia(n,e,t,i){const s=I.serve,o=I.court,r=Math.abs(t-s.sweetSpotCenter);let a="bad";r<=s.sweetSpotPerfectHalf?a="perfect":r<=s.sweetSpotGoodHalf&&(a="good");const c=Z(r/.45,0,1),l=Rn(i*3.1+t*17),u=Rn(i*2.7+e.x*11),d=e.z>=0?1:-1,h=Z(Math.abs(e.z),1.8,o.halfLength+1.5),f=(Z(t,.2,1)-s.sweetSpotCenter)*7.5,p=Z(h+f,1.8,o.halfLength+4.2),y=a==="perfect"?.22:a==="good"?.78:1.9,g={x:Z(e.x+l*y,-6.9,o.halfWidth+2.4),y:I.ball.radius,z:d*Z(p+u*y,1.8,o.halfLength+4.5)},m=s.underhandFlightBase-t*.32;return{velocity:xc(n,g,m,o.netHeight+(a==="bad"?.15:.72)),grade:a,errorRatio:c}}function kp(n,e,t,i){if(n.length===0)return null;let s=n[0],o=1/0;for(const r of n){const a=Math.abs(r.position.z);Math.abs(r.position.x-t);const c=Math.abs(a-2.4)+Math.abs(r.position.x)*.5;c<o&&(o=c,s=r)}return s}function Fs(n,e,t,i,s){const o=I.ball.gravity,r=I.ball.airDrag,a=Math.max(1.5,Math.hypot(e.x-n.x,e.z-n.z));let c=Z(a/t,.26,1.2),l=qn(n,e,c,o,r);if(Math.abs(l.z)>.1&&n.z*e.z<0){const u=Z(Math.abs(n.z)/Math.abs(l.z),.02,c*.95),d=n.y+l.y*u-.5*o*u*u;if(d<s){const h=(s-d)/Math.max(.08,u);c=Z(c+h*.045,c+.06,1.3),l=qn(n,e,c,o,r);const f=Z(Math.abs(n.z)/Math.max(.1,Math.abs(l.z)),.02,c*.95),p=n.y+l.y*f-.5*o*f*f;p<s&&(l.y+=(s-p)/Math.max(.08,f))}}return l}function xc(n,e,t,i){const s=I.ball.gravity,o=I.ball.airDrag;let r=qn(n,e,t,s,o);if(Math.abs(r.z)>.1&&n.z*e.z<0){const a=Z(-n.z/r.z,.04,t*.95);n.y+r.y*a-.5*s*a*a<i&&(r=qn(n,e,t+.22,s,o))}return r}function ut(n){return n==="A"?"B":"A"}function Ci(n,e){return{x:n.position.x+.16*e,y:n.position.y+I.player.height+.62,z:n.position.z-.44*e}}function sa(n,e,t){const i=I.touch.spike,s=Ci(n,e);if(Tl(t.position,s)>i.attackSphereRadius||t.position.y<n.position.y+.55)return{inRange:!1,grade:"miss",timingOffsetSec:.35,errorRatio:1};const r=n.velocity.y/I.player.gravity,a=(t.position.y-s.y)/7.2,c=Zn(t.position,s)/11.5,l=Math.hypot(r*.62,a*.85,c*.78),d=(Math.abs(r)>=Math.abs(a)?r>=0?1:-1:a>=0?1:-1)*l;let h="bad";l<=i.spikePerfectWindow?h="perfect":l<=i.spikeGoodWindow&&(h="good");const f=Z(l/(i.spikeGoodWindow*1.4),0,1);return{inRange:!0,grade:h,timingOffsetSec:d,errorRatio:f}}function wi(n,e,t,i,s,o){const r=I.touch.spike,a=I.court,c=I.ball,l=e===1?-1:1,u=Z(s,0,1),d=Rn(o*1.7+n.x*13+3.1),h=Rn(o*2.3+n.z*19+7.7),f=a.halfWidth+1.35,p=Z(t.aimX*e*f,-f,f),y=Z((t.aimDepth+1)*.5,0,1);if(i==="bad"){const N=r.spikeBadDeviation,k=Z(p+d*N,-6.9,a.halfWidth+2.4),V=Z(3.5+y*5.8+h*N,1.6,a.halfLength+2.6),$={x:k,y:c.radius,z:l*V},z=r.spikeMinSpeed*.9,O=Fs(n,$,z,l,a.netHeight-.35),W={x:l*7,y:d*5,z:0};return oa(n,O,W,!1)}const g=i==="perfect"&&u>=r.spikeGoldZoneStart&&u<=r.spikeGoldZoneEnd,m=Rt(r.spikeMinSpeed,r.spikeMaxSpeed,u),_=g?m*r.spikeGoldSpeedBonus:m,b=g?.04:i==="perfect"?.16:.65,v=Rt(1.7,4.9,u),w=Rt(2.2,10.6,u);let x=v+y*w;g&&(x=Math.max(2.1,x-1.4)),x=Z(x+h*b,1.6,a.halfLength+6.5);const A={x:Z(p+d*b,-7.3,a.halfWidth+2.8),y:c.radius,z:l*x},S=a.netHeight+(g?.16:Rt(.38,.18,u)),M=Fs(n,A,_,l,S),R={x:l*Rt(10,g?24:20,u),y:d*3,z:0};return oa(n,M,R,g)}function oa(n,e,t,i){const s=Wo(e),o=Math.round(s*3.6),r={position:{...n},velocity:{...e},spin:{...t},inPlay:!0},a=ft(r);return{velocity:e,spin:t,speedMs:s,speedKmh:o,goldBonus:i,predictedLanding:a.landingPos,predictedInBounds:a.willLand?a.inBounds:Ns(a.landingPos.x,a.landingPos.z)}}function hu(n,e,t,i){const s=(Rn(t*2.1+i*11.3)+1)*.5,o=(Rn(t*3.7+i*5.9+19)+1)*.5,r=Z((e+1)*.5,0,1);if(n==="easy"){const l=s<.48?"bad":s<.85?"good":"perfect",u=o<.4?.2+o*.4:.72+(o-.4)*.46;return{grade:l,power:Z(u,.15,1)}}if(n==="medium"){const l=s<.22?"bad":s<.68?"good":"perfect",u=Rt(.92,.78,r),d=Z(.55+o*(u-.42),.45,.94);return{grade:l,power:d}}const a=s<.06?"bad":s<.32?"good":"perfect";if(a==="perfect"&&r<=.82){const l=.76+o*.13;return{grade:a,power:l}}const c=Rt(.9,.68,r);return{grade:a,power:Z(c+(o-.5)*.12,.52,.93)}}function wo(n,e,t){const i=I.serve,s=I.ball,o=s.gravity,r=s.airDrag,a=Z(t,i.tossMinHeightLevel,i.tossMaxHeightLevel),c=Rt(i.tossMinPeakY,i.tossMaxPeakY,a),l=Math.max(.35,c-n.y),u=Math.max(.35,c-s.radius),d=Math.sqrt(2*l/o),h=Math.sqrt(2*u/o),f=Math.max(.45,d+h),p=Math.sqrt(2*o*l)*(1+r*d*.34),y=1+r*f*.5,g=(e.x-n.x)/f*y,m=(e.z-n.z)/f*y;return{x:g,y:p,z:m}}function Np(n,e,t){const i=wo(n,e,t),s={position:{...n},velocity:{...i},inPlay:!0},o=ft(s);let r=n.y;for(const a of o.points)a.y>r&&(r=a.y);return{points:o.points,velocity:i,peakY:r}}function Md(n,e,t,i,s,o,r){const a=I.serve,c=I.court,l=I.ball,u=t===1?-1:1,d=Z(s,0,1),h=Ci(e,t),f=Tl(n,h),p=1-Z(f/I.touch.spike.attackSphereRadius,0,1),y=o.grade==="perfect"?1:o.grade==="good"?.86:.56,g=Z((.24+d*.56+p*.24)*y,.14,1),m=o.grade==="perfect"&&d>=.72&&p>=.45,_=Rn(r*1.9+n.x*11+2.3),b=Rn(r*2.5+n.z*17+5.1),v=c.halfWidth+1.35,w=Z(i.aimX*t*v,-v,v),x=Z((i.aimDepth+1)*.5,0,1);if(o.grade==="bad"){const W=I.touch.spike.spikeBadDeviation,le={x:Z(w+_*W,-7.1,c.halfWidth+2.6),y:l.radius,z:u*Z(3.6+x*6.5+b*W,1.6,c.halfLength+3.2)},ae=Fs(n,le,a.jumpServeSpeedBad,u,c.netHeight-.3),ge={x:u*8,y:_*5,z:0};return{...oa(n,ae,ge,!1),power:g}}const E=Rt(a.serveSpikeMinSpeed,a.serveSpikeMaxSpeed,g),A=m?E*1.08:E,S=m?.08:o.grade==="perfect"?.25:.72,M=Rt(2.8,5,g),R=Rt(3.4,7.6,g);let N=M+x*R;m&&(N=Math.max(2.6,N-1.1)),N=Z(N+b*S,1.8,c.halfLength+4.8);const V={x:Z(w+_*S,-6.9,c.halfWidth+2.4),y:l.radius,z:u*N},$=c.netHeight+(m?.18:Rt(.42,.2,g)),z=Fs(n,V,A,u,$),O={x:u*Rt(11,m?24:20,g),y:_*3.5,z:0};return{...oa(n,z,O,m),power:g}}const Ra=["Léo","Caio","Bia"],du=["Vini","Rafa","Nina","Téo"];function Sc(n){switch(n){case 1:return[{x:0,zDist:4.5,role:"All-Round"}];case 2:return[{x:-1.8,zDist:4.8,role:"Defesa Esq"},{x:1.8,zDist:2.5,role:"Rede Dir"}];case 3:return[{x:0,zDist:5.5,role:"Fundo"},{x:-2.3,zDist:2.3,role:"Ponta Esq"},{x:2.3,zDist:2.3,role:"Levantador"}];case 4:return[{x:-1.8,zDist:5.8,role:"Fundo Esq"},{x:1.8,zDist:5.8,role:"Fundo Dir"},{x:-2.4,zDist:2.1,role:"Ponta Esq"},{x:2.4,zDist:2.1,role:"Levantador"}]}}class Up{state;spikeSlowMoEnabled=!0;serveChargeDir=1;serveTossDir=1;prevJumpHeld=new Map;prevPrimaryHeld=new Map;serveTimeoutTimer=0;serverTakeoffZ=null;constructor(e){this.state=this.createInitialState(e),this.positionPlayersForServe()}createInitialState(e){const t=[],i={A:1,B:-1},s=Sc(e.teamFormat),o=new Map;if(e.slots)for(const c of e.slots)o.set(`${c.team}-${c.slotIndex}`,{name:c.name,controller:c.controller});for(let c=0;c<e.teamFormat;c++){const l=s[c],u=`A-${c}`,d=o.get(u),h=!e.slots&&c===0,f=d?d.controller:h?"local":"bot",p=d?d.name:h?e.playerName||"Jogador":Ra[(c-1+Ra.length)%Ra.length];t.push({id:u,name:p,team:"A",slotIndex:c,controller:f,position:ke(l.x*i.A,0,l.zDist*i.A),velocity:ke(),facingYaw:Math.PI,isGrounded:!0,diveTimer:0,diveRecoveryTimer:0,diveCooldownTimer:0,diveDirX:0,diveDirZ:-1,touchCooldown:0,primaryBufferTimer:0,secondaryBufferTimer:0,setCharging:!1,setCharge:0,setChargeDir:1,releasedSetPower:.45,setAimTarget:ke(0,.04,I.touch.set.targetNetZ*i.A),lastAction:"none",actionAnimTimer:0,isBlocking:!1,isFrontRow:Pa(c,e.teamFormat,0),carryContactTimer:0,aiRole:l.role,aiState:"idle",aiTargetX:l.x*i.A,aiTargetZ:l.zDist*i.A})}for(let c=0;c<e.teamFormat;c++){const l=s[c],u=`B-${c}`,d=o.get(u),h=d?d.controller:"bot",f=d?d.name:du[c%du.length];t.push({id:u,name:f,team:"B",slotIndex:c,controller:h,position:ke(l.x*i.B,0,l.zDist*i.B),velocity:ke(),facingYaw:0,isGrounded:!0,diveTimer:0,diveRecoveryTimer:0,diveCooldownTimer:0,diveDirX:0,diveDirZ:1,touchCooldown:0,primaryBufferTimer:0,secondaryBufferTimer:0,setCharging:!1,setCharge:0,setChargeDir:1,releasedSetPower:.45,setAimTarget:ke(0,.04,I.touch.set.targetNetZ*i.B),lastAction:"none",actionAnimTimer:0,isBlocking:!1,isFrontRow:Pa(c,e.teamFormat,0),carryContactTimer:0,aiRole:l.role,aiState:"idle",aiTargetX:l.x*i.B,aiTargetZ:l.zDist*i.B})}const r={position:ke(0,1.2,I.court.serveLineZ),velocity:ke(),spin:ke(),inPlay:!1,lastTouchedByTeam:null,lastTouchedByPlayerId:null,lastTouchType:null,crossedNetSinceServe:!1,isServeBall:!0,simultaneousNetContest:!1,prediction:{willLand:!1,landingPos:ke(),timeToLand:0,landingSide:1,inBounds:!0,hitsNet:!1,points:[]}},a=e.playerName.trim()||"Jogador";return{tick:0,elapsedSec:0,phase:"serve_ready",phaseTimer:0,config:{...e,playerName:a},teamNames:e.teamNames??{A:`Time ${a}`,B:"Solares Bots"},teamSides:i,score:{A:0,B:0},setsWon:{A:0,B:0},currentSet:1,setHistory:[],servingTeam:"A",serverIndex:{A:0,B:0},activeServerId:"A-0",serveCharge:0,serveCharging:!1,serveTossed:!1,serveAimTarget:ke(0,0,-5.5),serveTossCharging:!1,serveTossHeight:0,serveTossTarget:ke(0,.04,I.court.serveLineZ-.4),serveClockRemaining:I.serve.serveShotClockSec,serveTossUsed:!1,currentSideTeam:"A",teamTouchCount:0,lastTouchPlayerId:null,firstTouchHardDefenseWindow:0,players:t,ball:r,stats:{A:{aces:0,attacks:0,blocks:0,errors:0},B:{aces:0,attacks:0,blocks:0,errors:0}},lastTouchEvent:null,lastPointBanner:null,spikeCharge:null,postSpikeSlowMoTimer:0,incomingSpikeTarget:null,lastSpikeDebug:null,winner:null}}getTeamBySide(e){return this.state.teamSides.A===e?"A":"B"}getLocalPlayer(e){if(e){const t=this.state.players.find(i=>i.id===e);if(t)return t}return this.state.players.find(t=>t.controller==="local")??this.state.players[0]}setPlayerController(e,t,i){const s=this.getPlayerById(e);s&&(s.controller=t,i!==void 0&&(s.name=i))}getPlayerById(e){return this.state.players.find(t=>t.id===e)}restartRally(){return this.state.phase==="match_over"?[]:(this.state.phase="serve_ready",this.state.phaseTimer=0,this.state.lastPointBanner=null,this.positionPlayersForServe(),[{type:"whistle"}])}positionPlayersForServe(){const e=this.state,t=Sc(e.config.teamFormat),i=e.servingTeam,s=e.serverIndex[i]%e.config.teamFormat;e.activeServerId=`${i}-${s}`;for(const c of e.players){const l=e.teamSides[c.team],u=t[c.slotIndex];c.velocity=ke(),c.isGrounded=!0,c.diveTimer=0,c.diveRecoveryTimer=0,c.diveCooldownTimer=0,c.touchCooldown=0,c.primaryBufferTimer=0,c.secondaryBufferTimer=0,c.setCharging=!1,c.setCharge=0,c.setChargeDir=1,c.releasedSetPower=.45,c.setAimTarget=ke(0,.04,I.touch.set.targetNetZ*l),c.isBlocking=!1,c.isFrontRow=Pa(c.slotIndex,e.config.teamFormat,e.serverIndex[c.team]),c.carryContactTimer=0,c.lastAction="none",c.actionAnimTimer=0,c.facingYaw=l===1?Math.PI:0,c.id===e.activeServerId?c.position=ke((u.x===0?0:Math.sign(u.x)*1.4)*l,0,I.court.serveLineZ*l):c.position=ke(u.x*l,0,u.zDist*l),c.aiTargetX=c.position.x,c.aiTargetZ=c.position.z}const o=this.getPlayerById(e.activeServerId),r=e.teamSides[i],a=r===1?-1:1;e.ball.position=ke(o.position.x+.32*r,1.18,o.position.z-.45*r),e.ball.velocity=ke(),e.ball.spin=ke(),e.ball.inPlay=!1,e.ball.lastTouchedByTeam=i,e.ball.lastTouchedByPlayerId=o.id,e.ball.lastTouchType=null,e.ball.crossedNetSinceServe=!1,e.ball.isServeBall=!0,e.ball.simultaneousNetContest=!1,e.ball.prediction=ft(e.ball),e.serveCharge=0,e.serveCharging=!1,e.serveTossed=!1,e.serveTossCharging=!1,e.serveTossHeight=0,e.serveTossTarget=ke(o.position.x,.04,o.position.z-.4*r),e.serveClockRemaining=I.serve.serveShotClockSec,e.serveTossUsed=!1,e.firstTouchHardDefenseWindow=0,this.serverTakeoffZ=null,e.spikeCharge=null,e.postSpikeSlowMoTimer=0,e.incomingSpikeTarget=null,this.serveChargeDir=1,this.serveTossDir=1,this.serveTimeoutTimer=0,e.serveAimTarget=ke(0,0,a*5.6),e.currentSideTeam=i,e.teamTouchCount=0,e.lastTouchPlayerId=null}step(e,t,i=t){const s=[],o=this.state;if(o.tick++,o.elapsedSec+=t,o.phase==="match_over")return s;if(o.phase==="point_scored"||o.phase==="set_over"){o.phaseTimer-=t,o.ball.inPlay&&(Ai(o.ball.position,o.ball.velocity,t),o.ball.prediction=ft(o.ball));for(const c of o.players)Lo(c,Sn(),t,{courtSide:o.teamSides[c.team],freezeMovement:!0});return o.phaseTimer<=0&&(o.phase==="set_over"&&this.startNextSet(),o.phase="serve_ready",o.lastPointBanner=null,this.positionPlayersForServe(),s.push({type:"whistle"})),s}const r=I.ai[o.config.difficulty].speedMultiplier,a=o.spikeCharge?.playerId??null;for(const c of o.players){if(c.id===a){c.velocity.y-=I.player.gravity*.45*t,c.position.x+=c.velocity.x*t,c.position.y=Math.max(.55,c.position.y+c.velocity.y*t),c.position.z+=c.velocity.z*t;continue}const l=e.get(c.id)??Sn(),u=o.phase==="serve_ready"&&c.id===o.activeServerId,d=c.controller==="bot"&&o.postSpikeSlowMoTimer>0?t*I.touch.spike.postSpikeSlowMoTimeScale:t,h=c.position.z,f=Lo(c,l,d,{courtSide:o.teamSides[c.team],speedMultiplier:c.controller==="bot"?r:1,restrictBehindBaseline:u});c.id===o.activeServerId&&(o.phase==="serve_ready"||o.phase==="serve_toss")&&(f.startedJump?this.serverTakeoffZ=h:c.isGrounded&&(this.serverTakeoffZ=null)),f.startedDive&&s.push({type:"dive",position:{...c.position}})}o.phase==="serve_ready"?this.stepServeReady(e,t,s):o.phase==="serve_toss"?this.stepServeToss(e,t,s):o.phase==="rally"&&(o.spikeCharge?this.stepSpikeCharge(e,i,s):(o.postSpikeSlowMoTimer>0&&(o.postSpikeSlowMoTimer=Math.max(0,o.postSpikeSlowMoTimer-i)),this.stepRally(e,t,s)));for(const c of o.players){const l=e.get(c.id)??Sn();this.prevJumpHeld.set(c.id,l.jump),this.prevPrimaryHeld.set(c.id,l.primaryHeld)}return s}stepServeReady(e,t,i){const s=this.state,o=this.getPlayerById(s.activeServerId),r=s.teamSides[o.team],a=r===1?-1:1,c=e.get(o.id)??Sn(),l=I.court,u=I.serve;if(s.serveClockRemaining=Math.max(0,s.serveClockRemaining-t),s.serveClockRemaining<=0){const b=ut(o.team);s.stats[o.team].errors++,this.awardPoint(b,"serve_timeout","ESTOURO DE 8s!",`${o.name} excedeu os 8 segundos após o apito`,i);return}s.ball.position.x=o.position.x+.34*r,s.ball.position.y=o.position.y+1.18+Math.sin(s.elapsedSec*4)*.03,s.ball.position.z=o.position.z-.44*r,s.ball.velocity=ke();const d=l.halfWidth+1.35,h=l.halfLength+1.4,f=Z(c.aimX*r*d,-d,d),p=Z((c.aimDepth+1)*.5,0,1);s.serveAimTarget={x:f,y:.04,z:a*(1.8+p*(h-1.8))};const y=l.halfWidth+l.serveZoneExtraX,g=l.serveLineZ+l.serveZoneDepth,m=Z(c.setTargetX*r*y,-y,y),_=Z(u.tossMinZFromNet+Z(c.setTargetZ,0,1)*(g-u.tossMinZFromNet),u.tossMinZFromNet,g);if(s.serveTossTarget={x:m,y:.04,z:r*_},c.secondaryHeld&&!s.serveCharging){s.serveTossCharging?(s.serveTossHeight+=this.serveTossDir*u.tossChargeRate*t,s.serveTossHeight>=u.tossMaxHeightLevel?(s.serveTossHeight=u.tossMaxHeightLevel,this.serveTossDir=-1):s.serveTossHeight<=u.tossMinHeightLevel&&(s.serveTossHeight=u.tossMinHeightLevel,this.serveTossDir=1)):(s.serveTossCharging=!0,s.serveTossHeight=u.tossMinHeightLevel,this.serveTossDir=1);return}else if(s.serveTossCharging&&!c.secondaryHeld&&!s.serveTossUsed){const b=Z(s.serveTossHeight,u.tossMinHeightLevel,u.tossMaxHeightLevel);s.serveTossCharging=!1,s.serveTossHeight=b,s.serveTossUsed=!0,s.phase="serve_toss",s.serveTossed=!0,s.ball.inPlay=!0,s.ball.velocity=wo(s.ball.position,s.serveTossTarget,b),s.ball.spin={x:-r*(2.5+b*4),y:0,z:0},s.ball.prediction=ft(s.ball),o.lastAction="set",o.actionAnimTimer=.28,o.secondaryBufferTimer=0;return}if(c.primaryHeld)s.serveCharging=!0,s.serveCharge+=this.serveChargeDir*I.serve.chargeRate*t,s.serveCharge>=1?(s.serveCharge=1,this.serveChargeDir=-1):s.serveCharge<=.25&&(s.serveCharge=.25,this.serveChargeDir=1);else if(s.serveCharging){if((!o.isGrounded&&this.serverTakeoffZ!==null?Math.abs(this.serverTakeoffZ):Math.abs(o.position.z))<=l.halfLength+I.rules.baselineFootFaultMargin){const S=ut(o.team);s.serveCharging=!1,s.serveCharge=0,s.stats[o.team].errors++,this.awardPoint(S,"foot_fault","FALTA DE PÉ!",`${o.name} pisou na linha de fundo ao sacar`,i);return}if(sr(o,r,s.serveAimTarget,s.players)){const S=ut(o.team);s.serveCharging=!1,s.serveCharge=0,s.stats[o.team].errors++,this.awardPoint(S,"screening","BARREIRA (CORTINA)!",`${s.teamNames[o.team]} obstruiu a visão do saque`,i);return}const v=Z(s.serveCharge,I.serve.minPower,I.serve.maxPower),{velocity:w,grade:x,errorRatio:E}=ia(s.ball.position,s.serveAimTarget,v,s.tick);s.ball.velocity=w,s.ball.spin={x:a*7,y:0,z:0},s.ball.inPlay=!0,s.ball.lastTouchedByTeam=o.team,s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType="serve_underhand",s.ball.isServeBall=!0,s.ball.crossedNetSinceServe=!1,s.ball.prediction=ft(s.ball),s.phase="rally",s.serveCharging=!1,s.serveCharge=0,s.currentSideTeam=o.team,s.teamTouchCount=1,s.lastTouchPlayerId=o.id,o.touchCooldown=I.player.touchActionCooldown,o.lastAction="serve_underhand",o.actionAnimTimer=.35;const A={tick:s.tick,playerId:o.id,playerName:o.name,team:o.team,touchType:"serve_underhand",grade:x,errorRatio:E,position:{...s.ball.position}};s.lastTouchEvent=A,i.push({type:"touch",touch:A})}else o.controller==="bot"&&(this.serveTimeoutTimer+=t,this.serveTimeoutTimer>I.serve.serveTimeoutSec&&(s.serveCharging=!0,s.serveCharge=.78))}stepServeToss(e,t,i){const s=this.state,o=this.getPlayerById(s.activeServerId),r=s.teamSides[o.team],a=r===1?-1:1,c=e.get(o.id)??Sn(),l=I.court;if(s.serveClockRemaining=Math.max(0,s.serveClockRemaining-t),s.serveClockRemaining<=0){const g=ut(o.team);s.serveTossHeight=0,s.stats[o.team].errors++,this.awardPoint(g,"serve_timeout","ESTOURO DE 8s!",`${o.name} excedeu os 8 segundos para golpear o saque`,i);return}const u=l.halfWidth+1.35,d=l.halfLength+1.4,h=Z(c.aimX*r*u,-u,u),f=Z((c.aimDepth+1)*.5,0,1);s.serveAimTarget={x:h,y:.04,z:a*(1.8+f*(d-1.8))};const p=Ai(s.ball.position,s.ball.velocity,t);if(s.ball.prediction=ft(s.ball),o.secondaryBufferTimer=0,(c.primaryAction||o.primaryBufferTimer>0)&&o.touchCooldown<=0)if(o.isGrounded){if(Math.hypot(o.position.x-s.ball.position.x,o.position.z-s.ball.position.z)<=I.touch.groundReach&&s.ball.position.y<=I.touch.maxHeightGround){if(Math.abs(o.position.z)<=l.halfLength+I.rules.baselineFootFaultMargin){const x=ut(o.team);s.serveTossHeight=0,s.stats[o.team].errors++,this.awardPoint(x,"foot_fault","FALTA DE PÉ!",`${o.name} pisou na linha de fundo ao sacar`,i);return}if(sr(o,r,s.serveAimTarget,s.players)){const x=ut(o.team);s.serveTossHeight=0,s.stats[o.team].errors++,this.awardPoint(x,"screening","BARREIRA (CORTINA)!",`${s.teamNames[o.team]} obstruiu a visão do saque`,i);return}const m=Z(.45+s.serveTossHeight*.42,.35,.92),{velocity:_,grade:b,errorRatio:v}=ia(s.ball.position,s.serveAimTarget,m,s.tick);s.ball.velocity=_,s.ball.spin={x:a*7,y:0,z:0},s.ball.lastTouchedByTeam=o.team,s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType="serve_underhand",s.ball.isServeBall=!0,s.ball.crossedNetSinceServe=!1,s.ball.prediction=ft(s.ball),s.phase="rally",s.serveTossed=!1,s.serveTossHeight=0,s.currentSideTeam=o.team,s.teamTouchCount=1,s.lastTouchPlayerId=o.id,o.touchCooldown=I.player.touchActionCooldown,o.primaryBufferTimer=0,o.lastAction="serve_underhand",o.actionAnimTimer=.35;const w={tick:s.tick,playerId:o.id,playerName:o.name,team:o.team,touchType:"serve_underhand",grade:b,errorRatio:v,position:{...s.ball.position}};s.lastTouchEvent=w,i.push({type:"touch",touch:w});return}}else{const g=sa(o,r,s.ball);if(!g.inRange)c.primaryAction&&(o.lastAction="spike",o.actionAnimTimer=.36,o.touchCooldown=.24,o.primaryBufferTimer=0,i.push({type:"spike_miss",playerId:o.id,playerName:o.name,grade:"miss",position:{...o.position}}));else{if((this.serverTakeoffZ!==null?Math.abs(this.serverTakeoffZ):Math.abs(o.position.z))<=l.halfLength+I.rules.baselineFootFaultMargin){const v=ut(o.team);s.serveTossHeight=0,s.stats[o.team].errors++,this.awardPoint(v,"foot_fault","FALTA DE PÉ!",`${o.name} pisou na linha antes de saltar para o saque`,i);return}if(sr(o,r,s.serveAimTarget,s.players)){const v=ut(o.team);s.serveTossHeight=0,s.stats[o.team].errors++,this.awardPoint(v,"screening","BARREIRA (CORTINA)!",`${s.teamNames[o.team]} obstruiu a visão do saque`,i);return}const _=Md(s.ball.position,o,r,c,s.serveTossHeight,g,s.tick);s.ball.velocity=_.velocity,s.ball.spin=_.spin,s.ball.lastTouchedByTeam=o.team,s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType="serve_jump",s.ball.isServeBall=!0,s.ball.crossedNetSinceServe=!1,s.ball.prediction=ft(s.ball),s.phase="rally",s.serveTossed=!1,s.serveTossHeight=0,s.postSpikeSlowMoTimer=this.spikeSlowMoEnabled?I.touch.spike.postSpikeSlowMoDuration:0,s.currentSideTeam=o.team,s.teamTouchCount=1,s.lastTouchPlayerId=o.id,o.touchCooldown=I.player.touchActionCooldown,o.primaryBufferTimer=0,o.lastAction="spike",o.actionAnimTimer=.45;const b={tick:s.tick,playerId:o.id,playerName:o.name,team:o.team,touchType:"serve_jump",grade:g.grade,errorRatio:g.errorRatio,position:{...s.ball.position},timingOffsetSec:g.timingOffsetSec,power:_.power,speedKmh:_.speedKmh,goldBonus:_.goldBonus};s.lastTouchEvent=b,i.push({type:"touch",touch:b,intensity:Z(_.power,.35,1)});return}}if(p.hitGround){const g=ut(o.team);s.serveTossHeight=0,s.stats[o.team].errors++,this.awardPoint(g,"net_fault","ERRO DE SAQUE!",`${o.name} perdeu o tempo do saque`,i)}}stepRally(e,t,i){const s=this.state,o=I.court,r=I.rules;s.firstTouchHardDefenseWindow>0&&(s.firstTouchHardDefenseWindow=Math.max(0,s.firstTouchHardDefenseWindow-t));const a=s.postSpikeSlowMoTimer>0?t*I.touch.spike.postSpikeSlowMoTimeScale:t,c=Wo(s.ball.velocity),l=Ai(s.ball.position,s.ball.velocity,a);if(l.hitNet&&i.push({type:"net_hit",position:{...s.ball.position}}),l.hitAntennaOrOutside||l.hitPost||l.hitExternalObject){const p=s.ball.simultaneousNetContest?this.getTeamBySide(sn(s.ball.position.z)===1?-1:1):s.ball.lastTouchedByTeam??s.servingTeam,y=ut(p);s.ball.simultaneousNetContest=!1,s.postSpikeSlowMoTimer=0,s.stats[p].errors++;const g=l.hitAntennaOrOutside?"ANTENA!":l.hitPost?"POSTE!":"FORA (OBJETO)!",m=l.hitAntennaOrOutside?`Bola de ${s.teamNames[p]} passou fora/na antena`:l.hitPost?`Bola de ${s.teamNames[p]} tocou no poste`:`Bola de ${s.teamNames[p]} tocou fora da área de jogo`;this.awardPoint(y,"antenna_or_object",g,m,i);return}if(l.crossedNet){const p=this.getTeamBySide(l.currentSide);s.ball.isServeBall&&(s.ball.crossedNetSinceServe=!0),s.currentSideTeam!==p&&(s.currentSideTeam=p,s.teamTouchCount=0,s.lastTouchPlayerId=null,s.firstTouchHardDefenseWindow=0)}if(s.ball.isServeBall&&!s.ball.crossedNetSinceServe&&s.ball.lastTouchedByTeam===s.servingTeam){const p=this.getPlayerById(s.activeServerId);if(p){const y=s.teamSides[p.team];if(sr(p,y,s.serveAimTarget,s.players)){const g=ut(p.team);s.stats[p.team].errors++,this.awardPoint(g,"screening","BARREIRA (CORTINA)!",`${s.teamNames[p.team]} obstruiu a trajetória do saque`,i);return}}}if(l.hitGround){i.push({type:"ground_bounce",position:{...s.ball.position},intensity:Z(Math.abs(s.ball.velocity.y)/10,.2,1)}),this.resolveGroundPoint(i);return}for(const p of s.players){const y=e.get(p.id)??Sn(),g=p.position.y+1.45,m=Math.hypot(p.position.x-s.ball.position.x,g-s.ball.position.y,p.position.z-s.ball.position.z);if((y.primaryHeld||y.secondaryHeld)&&m<=r.carryContactRadius&&s.ball.position.y>=.35&&s.ball.position.y<=p.position.y+2.45){if(p.carryContactTimer+=t,p.carryContactTimer>=r.maxCarryContactSec){const _=ut(p.team);p.carryContactTimer=0,s.stats[p.team].errors++,this.awardPoint(_,"carried_ball","BOLA CARREGADA!",`${p.name} reteve/carregou a bola em vez de rebatê-la`,i);return}}else p.carryContactTimer=Math.max(0,p.carryContactTimer-t*3)}for(const p of s.players){const y=s.teamSides[p.team];if(uu(p,y,s.ball,s.players,s.spikeCharge,s.teamTouchCount)){const m=ut(p.team);s.stats[p.team].errors++,this.awardPoint(m,"net_interference","INVASÃO NO BLOQUEIO!",`${p.name} interferiu no espaço adversário antes do ataque`,i);return}const g=Ip(p,y,s.ball,s.tick);if(g){if(s.ball.isServeBall&&s.ball.crossedNetSinceServe&&p.team!==s.ball.lastTouchedByTeam){const v=ut(p.team);s.stats[p.team].errors++,this.awardPoint(v,"illegal_serve_attack","BLOQUEIO NO SAQUE!",`${p.name} tentou bloquear o saque adversário`,i);return}if(!p.isFrontRow&&s.ball.position.y>=o.netHeight-I.ball.radius){const v=ut(p.team);s.stats[p.team].errors++,this.awardPoint(v,"back_row_block","BLOQUEIO IRREGULAR!",`${p.name} é jogador de fundo e não pode bloquear acima da rede`,i);return}const m=oo(p,s.players);if(m){const v=ut(p.team);s.stats[p.team].errors++,this.awardPoint(v,"assisted_hit","TOQUE APOIADO!",`${p.name} apoiou-se ${m==="teammate"?"em um companheiro":"na estrutura da rede"}`,i);return}const _=Math.abs(s.ball.position.z)<=1.25&&s.ball.position.y>=o.netHeight-.25?s.players.find(v=>{if(v.team===p.team||v.isGrounded||v.touchCooldown>0)return!1;const w=e.get(v.id)??Sn();return w.primaryAction||v.primaryBufferTimer>0||w.secondaryAction||v.secondaryBufferTimer>0||v.isBlocking?Zn(v.position,s.ball.position)<=I.touch.airReach:!1}):void 0;if(_){this.resolveSimultaneousOpponentNetTouch(p,_,i);return}s.ball.velocity=g.newVelocity,s.ball.spin=g.newSpin,s.ball.lastTouchedByTeam=p.team,s.ball.lastTouchedByPlayerId=p.id,s.ball.lastTouchType="block",s.ball.isServeBall=!1,s.ball.simultaneousNetContest=!1,s.ball.prediction=ft(s.ball),s.postSpikeSlowMoTimer=0,s.currentSideTeam=this.getTeamBySide(sn(s.ball.position.z)),s.teamTouchCount=0,s.lastTouchPlayerId=null,s.firstTouchHardDefenseWindow=0,p.touchCooldown=I.player.touchActionCooldown,p.lastAction="block",p.actionAnimTimer=.4;const b={tick:s.tick,playerId:p.id,playerName:p.name,team:p.team,touchType:"block",grade:g.grade,errorRatio:g.errorRatio,position:{...s.ball.position}};s.lastTouchEvent=b,i.push({type:"touch",touch:b});return}}const u=sn(s.ball.position.z),d=[...s.players].sort((p,y)=>{const g=s.teamSides[p.team]===u?0:1,m=s.teamSides[y.team]===u?0:1;if(g!==m)return g-m;const _=Math.hypot(p.position.x-s.ball.position.x,p.position.z-s.ball.position.z),b=Math.hypot(y.position.x-s.ball.position.x,y.position.z-s.ball.position.z);return Math.abs(_-b)>1e-6?_-b:p.id.localeCompare(y.id)}),h=[];for(const p of d){const y=s.teamSides[p.team];if(s.ball.position.z*y<-.35)continue;const g=e.get(p.id)??Sn(),m=I.touch.spike;if(!p.isGrounded&&Math.abs(p.position.z)<=m.attackNetZoneZ&&p.touchCooldown<=0&&(g.primaryAction||p.primaryBufferTimer>0)&&!g.secondaryAction&&p.secondaryBufferTimer<=0){const x=sa(p,y,s.ball);if(!x.inRange){g.primaryAction&&(p.lastAction="spike",p.actionAnimTimer=.34,p.touchCooldown=.24,p.primaryBufferTimer=0,s.lastSpikeDebug={timingOffsetSec:x.timingOffsetSec,grade:"miss",power:0,goldBonus:!1,speedKmh:0,speedMs:0,predictedLanding:{...s.ball.prediction.landingPos},predictedInBounds:s.ball.prediction.inBounds},i.push({type:"spike_miss",playerId:p.id,playerName:p.name,grade:"miss",position:{...p.position}}));continue}if(s.ball.isServeBall&&s.ball.crossedNetSinceServe&&p.team!==s.ball.lastTouchedByTeam&&Math.abs(p.position.z)<=o.attackZoneZ&&s.ball.position.y-I.ball.radius>o.netHeight){const N=ut(p.team);s.stats[p.team].errors++,this.awardPoint(N,"illegal_serve_attack","ATAQUE NO SAQUE!",`${p.name} atacou o saque na zona de frente acima da rede`,i);return}const E=oo(p,s.players);if(E){const N=ut(p.team);s.stats[p.team].errors++,this.awardPoint(N,"assisted_hit","TOQUE APOIADO!",`${p.name} apoiou-se ${E==="teammate"?"em um companheiro":"na estrutura da rede"}`,i);return}if(Math.abs(s.ball.position.z)<=1.25&&s.ball.position.y>=o.netHeight-.25){const N=d.find(k=>{if(k.team===p.team||k.isGrounded||k.touchCooldown>0)return!1;const V=e.get(k.id)??Sn();return(V.primaryAction||k.primaryBufferTimer>0||V.secondaryAction||k.secondaryBufferTimer>0||k.isBlocking)&&Zn(k.position,s.ball.position)<=I.touch.airReach});if(N){this.resolveSimultaneousOpponentNetTouch(p,N,i);return}}const A=p.controller==="bot";if((!A||m.botSpikesTriggerSlowMo)&&(x.grade==="perfect"||x.grade==="good")){if(s.currentSideTeam===p.team){if(s.lastTouchPlayerId===p.id){const O=ut(p.team);s.stats[p.team].errors++,this.awardPoint(O,"double_touch","TOQUE DUPLO!",`${p.name} tocou duas vezes seguidas`,i);return}if(s.teamTouchCount+1>r.maxTouchesPerTeam){const O=ut(p.team);s.stats[p.team].errors++,this.awardPoint(O,"four_touches","4 TOQUES!",`${s.teamNames[p.team]} excedeu 3 toques`,i);return}}const N=Ci(p,y);s.ball.position={...N},s.ball.velocity=ke(),p.primaryBufferTimer=0,p.lastAction="spike",p.actionAnimTimer=.45;const k=this.spikeSlowMoEnabled,V=k?m.spikeSlowMoDuration:m.spikeNoSlowMoDuration,$=.05,z=wi(N,y,g,x.grade,$,s.tick);s.spikeCharge={playerId:p.id,team:p.team,grade:x.grade,timingOffsetSec:x.timingOffsetSec,realElapsedSec:0,durationSec:V,power:$,useSlowMo:k,hasGoldZone:x.grade==="perfect",predictedLanding:z.predictedLanding,predictedInBounds:z.predictedInBounds,predictedSpeedKmh:z.speedKmh},s.lastSpikeDebug={timingOffsetSec:x.timingOffsetSec,grade:x.grade,power:$,goldBonus:z.goldBonus,speedKmh:z.speedKmh,speedMs:z.speedMs,predictedLanding:z.predictedLanding,predictedInBounds:z.predictedInBounds},i.push({type:"spike_timing",playerId:p.id,playerName:p.name,grade:x.grade,position:{...N}});return}const M=A?hu(s.config.difficulty,g.aimDepth,s.tick,p.slotIndex):{grade:"bad",power:.15},R=wi(s.ball.position,y,g,M.grade,M.power,s.tick);this.applySpikeRelease(p,M.grade,x.timingOffsetSec,x.errorRatio,M.power,R,i);return}const b=s.players.filter(x=>x.team===p.team),v=s.currentSideTeam===p.team?s.teamTouchCount:0,w=Sd(p,g,y,s.ball,b,v,s.config.teamFormat,s.tick,!1);w&&h.push({player:p,outcome:w,side:y})}if(h.length>0){const p=h[0],y=h.find(S=>S.player.team!==p.player.team);if(y&&Math.abs(s.ball.position.z)<=1.25&&s.ball.position.y>=o.netHeight-.25){this.resolveSimultaneousOpponentNetTouch(p.player,y.player,i);return}const g=h.find(S=>S.player.team===p.player.team&&S.player.id!==p.player.id);if(g){const S=p.player,M=g.player,R=oo(S,s.players),N=oo(M,s.players);if(R||N){const $=ut(S.team);s.stats[S.team].errors++,this.awardPoint($,"assisted_hit","TOQUE APOIADO!",`${R?S.name:M.name} apoiou-se para alcançar a bola`,i);return}s.currentSideTeam!==S.team&&(s.currentSideTeam=S.team,s.teamTouchCount=0,s.lastTouchPlayerId=null,s.firstTouchHardDefenseWindow=0);const k=s.teamTouchCount+2;if(k>r.maxTouchesPerTeam){const $=ut(S.team);s.stats[S.team].errors++,this.awardPoint($,"four_touches","4 TOQUES!",`Toque simultâneo de ${S.name} e ${M.name} excedeu 3 toques`,i);return}s.postSpikeSlowMoTimer=0,s.teamTouchCount=k,s.lastTouchPlayerId=null,s.firstTouchHardDefenseWindow=0,s.ball.velocity={x:(p.outcome.newVelocity.x+g.outcome.newVelocity.x)*.5,y:Math.max(p.outcome.newVelocity.y,g.outcome.newVelocity.y),z:(p.outcome.newVelocity.z+g.outcome.newVelocity.z)*.5},s.ball.spin=p.outcome.newSpin,s.ball.lastTouchedByTeam=S.team,s.ball.lastTouchedByPlayerId=S.id,s.ball.lastTouchType=p.outcome.touchType,s.ball.isServeBall=!1,s.ball.simultaneousNetContest=!1,s.ball.prediction=ft(s.ball);for(const $ of[S,M])$.touchCooldown=I.player.touchActionCooldown,$.primaryBufferTimer=0,$.secondaryBufferTimer=0,$.lastAction=p.outcome.touchType,$.actionAnimTimer=.36;const V={tick:s.tick,playerId:S.id,playerName:`${S.name} & ${M.name}`,team:S.team,touchType:p.outcome.touchType,grade:p.outcome.grade,errorRatio:p.outcome.errorRatio,position:{...s.ball.position}};s.lastTouchEvent=V,i.push({type:"touch",touch:V});return}const m=p.player,_=p.outcome;if(s.ball.isServeBall&&s.ball.crossedNetSinceServe&&m.team!==s.ball.lastTouchedByTeam&&(_.touchType==="spike"||_.touchType==="tip")&&Math.abs(m.position.z)<=o.attackZoneZ&&s.ball.position.y-I.ball.radius>o.netHeight){const S=ut(m.team);s.stats[m.team].errors++,this.awardPoint(S,"illegal_serve_attack","ATAQUE NO SAQUE!",`${m.name} atacou o saque na zona de frente acima da rede`,i);return}const b=oo(m,s.players);if(b){const S=ut(m.team);s.stats[m.team].errors++,this.awardPoint(S,"assisted_hit","TOQUE APOIADO!",`${m.name} apoiou-se ${b==="teammate"?"em um companheiro":"na estrutura da rede"}`,i);return}const v=s.ball.isServeBall&&s.ball.crossedNetSinceServe,w=s.ball.lastTouchType==="spike"||s.ball.lastTouchType==="serve_jump"||c>=r.hardDefenseBallSpeed;s.currentSideTeam!==m.team&&(s.currentSideTeam=m.team,s.teamTouchCount=0,s.lastTouchPlayerId=null,s.firstTouchHardDefenseWindow=0);let x=!1;if(s.lastTouchPlayerId===m.id)if(s.teamTouchCount===1&&s.firstTouchHardDefenseWindow>0&&m.carryContactTimer<=.05)x=!0,s.firstTouchHardDefenseWindow=0;else{const M=ut(m.team);s.stats[m.team].errors++,this.awardPoint(M,"double_touch","TOQUE DUPLO!",`${m.name} tocou duas vezes seguidas`,i);return}const E=x?s.teamTouchCount:s.teamTouchCount+1;if(E>r.maxTouchesPerTeam){const S=ut(m.team);s.stats[m.team].errors++,this.awardPoint(S,"four_touches","4 TOQUES!",`${s.teamNames[m.team]} excedeu 3 toques`,i);return}!x&&E===1&&(v||w)?s.firstTouchHardDefenseWindow=r.firstTouchMultiContactWindowSec:x||(s.firstTouchHardDefenseWindow=0),s.postSpikeSlowMoTimer=0,s.teamTouchCount=E,s.lastTouchPlayerId=m.id,s.ball.velocity=_.newVelocity,s.ball.spin=_.newSpin,s.ball.lastTouchedByTeam=m.team,s.ball.lastTouchedByPlayerId=m.id,s.ball.lastTouchType=_.touchType,s.ball.isServeBall=!1,s.ball.simultaneousNetContest=!1,s.ball.prediction=ft(s.ball),m.touchCooldown=I.player.touchActionCooldown,m.primaryBufferTimer=0,m.secondaryBufferTimer=0,m.lastAction=_.touchType,m.actionAnimTimer=.36;const A={tick:s.tick,playerId:m.id,playerName:m.name,team:m.team,touchType:_.touchType,grade:_.grade,errorRatio:_.errorRatio,position:{...s.ball.position}};s.lastTouchEvent=A,i.push({type:"touch",touch:A});return}s.ball.prediction=ft(s.ball),s.incomingSpikeTarget=null;const f=I.touch.spike;for(const p of s.players){if(p.controller!=="bot"||p.isGrounded)continue;const y=s.teamSides[p.team];if(Math.abs(p.position.z)>f.attackNetZoneZ||sn(s.ball.position.z)!==y)continue;if(Math.hypot(p.position.x-s.ball.position.x,p.position.z-s.ball.position.z)<=3.6&&s.ball.position.y>=1.65){const m=e.get(p.id)??Sn(),_=Ci(p,y),b=hu(s.config.difficulty,m.aimDepth,s.tick,p.slotIndex),v=wi(_,y,m,b.grade,b.power,s.tick);s.incomingSpikeTarget={playerId:p.id,team:p.team,landingPos:v.predictedLanding,inBounds:v.predictedInBounds};break}}}stepSpikeCharge(e,t,i){const s=this.state,o=s.spikeCharge;if(!o)return;const r=this.getPlayerById(o.playerId);if(!r){s.spikeCharge=null;return}const a=s.teamSides[r.team],c=e.get(r.id)??Sn();o.realElapsedSec=Math.min(o.durationSec,o.realElapsedSec+t),o.power=Z(o.realElapsedSec/o.durationSec,.05,1);const l=Ci(r,a);s.ball.position={...l},s.ball.velocity=ke();for(const f of s.players){if(f.team===r.team)continue;const p=s.teamSides[f.team];if(uu(f,p,s.ball,s.players,o,s.teamTouchCount)){const y=ut(f.team);s.spikeCharge=null,s.stats[f.team].errors++,this.awardPoint(y,"net_interference","INVASÃO NO BLOQUEIO!",`${f.name} interferiu durante o golpe de ataque de ${r.name}`,i);return}}const u=wi(l,a,c,o.grade,o.power,s.tick);o.predictedLanding=u.predictedLanding,o.predictedInBounds=u.predictedInBounds,o.predictedSpeedKmh=u.speedKmh,s.lastSpikeDebug={timingOffsetSec:o.timingOffsetSec,grade:o.grade,power:o.power,goldBonus:u.goldBonus,speedKmh:u.speedKmh,speedMs:u.speedMs,predictedLanding:u.predictedLanding,predictedInBounds:u.predictedInBounds};const d=!c.primaryHeld&&o.realElapsedSec>=.035,h=o.realElapsedSec>=o.durationSec;if(d||h){const f=Z(Math.abs(o.timingOffsetSec)/.2,0,1);s.spikeCharge=null,this.applySpikeRelease(r,o.grade,o.timingOffsetSec,f,o.power,u,i)}}applySpikeRelease(e,t,i,s,o,r,a){const c=this.state;if(c.currentSideTeam!==e.team&&(c.currentSideTeam=e.team,c.teamTouchCount=0,c.lastTouchPlayerId=null),c.lastTouchPlayerId===e.id){const d=ut(e.team);c.stats[e.team].errors++,this.awardPoint(d,"double_touch","TOQUE DUPLO!",`${e.name} tocou duas vezes seguidas`,a);return}const l=c.teamTouchCount+1;if(l>I.rules.maxTouchesPerTeam){const d=ut(e.team);c.stats[e.team].errors++,this.awardPoint(d,"four_touches","4 TOQUES!",`${c.teamNames[e.team]} excedeu 3 toques`,a);return}c.teamTouchCount=l,c.lastTouchPlayerId=e.id,c.ball.velocity=r.velocity,c.ball.spin=r.spin,c.ball.lastTouchedByTeam=e.team,c.ball.lastTouchedByPlayerId=e.id,c.ball.lastTouchType="spike",c.ball.isServeBall=!1,c.ball.simultaneousNetContest=!1,c.ball.prediction=ft(c.ball),c.postSpikeSlowMoTimer=this.spikeSlowMoEnabled?I.touch.spike.postSpikeSlowMoDuration:0,e.touchCooldown=I.player.touchActionCooldown,e.primaryBufferTimer=0,e.secondaryBufferTimer=0,e.lastAction="spike",e.actionAnimTimer=.42,c.lastSpikeDebug={timingOffsetSec:i,grade:t,power:o,goldBonus:r.goldBonus,speedKmh:r.speedKmh,speedMs:r.speedMs,predictedLanding:r.predictedLanding,predictedInBounds:r.predictedInBounds};const u={tick:c.tick,playerId:e.id,playerName:e.name,team:e.team,touchType:"spike",grade:t,errorRatio:s,position:{...c.ball.position},timingOffsetSec:i,power:o,speedKmh:r.speedKmh,goldBonus:r.goldBonus};c.lastTouchEvent=u,a.push({type:"touch",touch:u,intensity:Z(o,.25,1)})}resolveGroundPoint(e){const t=this.state;t.postSpikeSlowMoTimer=0;const i=t.ball.position,s=sn(i.z),o=this.getTeamBySide(s),r=Ns(i.x,i.z),a=t.ball.lastTouchedByTeam??t.servingTeam;if(!r){if(t.ball.simultaneousNetContest){const u=this.getTeamBySide(s===1?-1:1),d=ut(u);t.ball.simultaneousNetContest=!1,t.stats[u].errors++,this.awardPoint(d,"out_of_bounds","FORA (DISPUTA)!",`Toque simultâneo na rede — falta do lado oposto (${t.teamNames[u]})`,e);return}const l=ut(a);t.ball.lastTouchType==="block"?(t.stats[l].attacks++,this.awardPoint(l,"out_of_bounds","EXPLOROU BLOQUEIO!",`Cortada de ${t.teamNames[l]} explorou o bloqueio para fora`,e)):(t.stats[a].errors++,this.awardPoint(l,"out_of_bounds","FORA!",`Bola fora de ${t.teamNames[a]}`,e));return}const c=ut(o);if(a===o){t.stats[o].errors++;const l=t.ball.isServeBall?"SAQUE NA REDE!":"REDE!";this.awardPoint(c,"net_fault",l,`${t.teamNames[o]} não passou a bola`,e);return}if(t.ball.isServeBall&&t.ball.crossedNetSinceServe){t.stats[c].aces++,this.awardPoint(c,"ace","ACE!",`Saque indefensável de ${t.teamNames[c]}!`,e);return}if(t.ball.lastTouchType==="block"){t.stats[c].blocks++,this.awardPoint(c,"block_point","BLOQUEIO!",`Paredão de ${t.teamNames[c]}!`,e);return}if(t.ball.lastTouchType==="spike"||t.ball.lastTouchType==="tip"){t.stats[c].attacks++;const l=t.ball.lastTouchType==="tip"?"LARGADA!":"CORTADA!";this.awardPoint(c,"in_bounds",l,`Ponto de ataque de ${t.teamNames[c]}`,e);return}this.awardPoint(c,"in_bounds","PONTO!",`Ponto para ${t.teamNames[c]}`,e)}resolveSimultaneousOpponentNetTouch(e,t,i){const s=this.state,o=s.teamSides[e.team],r=s.teamSides[t.team],a=e.position.y>=t.position.y?r:o,c=this.getTeamBySide(a);s.ball.velocity={x:Z((e.velocity.x+t.velocity.x)*.35,-3.5,3.5),y:5.8,z:a*3.2},s.ball.spin={x:a*4,y:0,z:0},s.ball.lastTouchedByTeam=e.team,s.ball.lastTouchedByPlayerId=null,s.ball.lastTouchType="block",s.ball.isServeBall=!1,s.ball.simultaneousNetContest=!0,s.ball.prediction=ft(s.ball),s.postSpikeSlowMoTimer=0,s.currentSideTeam=c,s.teamTouchCount=0,s.lastTouchPlayerId=null,s.firstTouchHardDefenseWindow=0;for(const u of[e,t])u.touchCooldown=I.player.touchActionCooldown,u.primaryBufferTimer=0,u.secondaryBufferTimer=0,u.lastAction="block",u.actionAnimTimer=.38;const l={tick:s.tick,playerId:e.id,playerName:`${e.name} × ${t.name}`,team:e.team,touchType:"block",grade:"good",errorRatio:.35,position:{...s.ball.position}};s.lastTouchEvent=l,i.push({type:"touch",touch:l})}awardPoint(e,t,i,s,o){const r=this.state,a=r.servingTeam;r.score[e]++,e!==a&&(r.servingTeam=e,r.serverIndex[e]=(r.serverIndex[e]+1)%r.config.teamFormat);const c={tick:r.tick,winner:e,reason:t,label:i,detail:s};r.lastPointBanner=c,o.push({type:"point",point:c});const l=ut(e),u=r.config.pointsPerSet;if(r.score[e]>=u&&r.score[e]-r.score[l]>=2){r.setsWon[e]++,r.setHistory.push({a:r.score.A,b:r.score.B});const h=Math.ceil(r.config.bestOf/2);r.setsWon[e]>=h?(r.phase="match_over",r.winner=e,r.phaseTimer=0,o.push({type:"match_over"})):(r.phase="set_over",r.phaseTimer=I.rules.pointCelebrateDuration+.8,r.lastPointBanner={tick:r.tick,winner:e,reason:t,label:`SET ${r.currentSet} — ${r.teamNames[e]}!`,detail:`${r.score.A} x ${r.score.B}`},o.push({type:"set_over"}))}else r.phase="point_scored",r.phaseTimer=I.rules.pointCelebrateDuration}startNextSet(){const e=this.state;if(e.currentSet++,e.score={A:0,B:0},e.config.switchSides){const t=e.teamSides.A;e.teamSides.A=e.teamSides.B,e.teamSides.B=t}e.servingTeam=e.currentSet%2===1?"A":"B"}}class Bp{memories=new Map;reset(){this.memories.clear()}getMemory(e){let t=this.memories.get(e);return t||(t={reactionTimer:0,knownBallX:0,knownBallZ:0,serveWaitTimer:.75,serveUseJump:!1,serveTargetCharge:.78,serveAimX:0,serveAimDepth:.4,plannedErrorOffset:0,lastBallEventTick:-1},this.memories.set(e,t)),t}pseudoRand(e){const t=Math.sin(e*91.3458+47.123)*43758.5453;return t-Math.floor(t)}computeInputs(e,t){const i=new Map,s=I.ai[e.config.difficulty],o=Sc(e.config.teamFormat),r={A:this.selectDesignatedPlayer(e,"A"),B:this.selectDesignatedPlayer(e,"B")};for(const a of e.players){if(a.controller!=="bot")continue;const c=this.getMemory(a.id),l=Sn(),u=e.teamSides[a.team],d=ut(a.team),h=e.teamSides[d],f=o[a.slotIndex],p=e.lastTouchEvent?.tick??0;if(p!==c.lastBallEventTick){c.lastBallEventTick=p,c.reactionTimer=s.reactionDelaySec*(.75+this.pseudoRand(e.tick+a.slotIndex)*.5);const v=this.pseudoRand(e.tick*3+a.slotIndex*11);v<s.errorRate?c.plannedErrorOffset=.85:v<s.errorRate+s.perfectChance?c.plannedErrorOffset=.08:c.plannedErrorOffset=.42}if(c.reactionTimer>0)c.reactionTimer=Math.max(0,c.reactionTimer-t);else{const v=c.plannedErrorOffset>.75?1.05:0,w=this.pseudoRand(c.lastBallEventTick+a.slotIndex)>.5?1:-1;c.knownBallX=e.ball.prediction.landingPos.x+v*w,c.knownBallZ=e.ball.prediction.landingPos.z+v*.6*w}if(e.phase==="serve_ready"){if(e.activeServerId===a.id)this.driveBotServeReady(e,a,c,l,u,h,t);else{a.aiState="ready";let v=f.x*u;if(a.team===e.servingTeam){const w=e.players.find(x=>x.id===e.activeServerId);if(w&&Math.abs(v-w.position.x)<1.65){const x=a.slotIndex%2===0?-1:1;v=Z(w.position.x+x*2.2,-4.5+.6,I.court.halfWidth-.6)}}this.steerToWorld(a,v,f.zDist*u,u,l,.35)}i.set(a.id,l);continue}if(e.phase==="serve_toss"){if(e.activeServerId===a.id)this.driveBotServeToss(e,a,c,l,u);else if(a.aiState="ready",a.team===e.servingTeam){const v=e.players.find(w=>w.id===e.activeServerId);if(v&&Math.abs(a.position.x-v.position.x)<1.65){const w=a.slotIndex%2===0?-1:1,x=Z(v.position.x+w*2.2,-4.5+.6,I.court.halfWidth-.6);this.steerToWorld(a,x,f.zDist*u,u,l,.35)}}i.set(a.id,l);continue}if(e.phase!=="rally"){a.aiState="celebrate",i.set(a.id,l);continue}const y=e.ball.prediction,g=sn(e.ball.position.z)===u,m=y.willLand&&y.landingSide===u,_=r[a.team]===a.id,b=this.findOpponentNetAttacker(e,d,h);if(!_&&a.isFrontRow&&!e.ball.isServeBall&&b&&f.zDist<=3.2&&this.pseudoRand(e.tick*.05+a.slotIndex)<s.blockChance+.15){a.aiState="block";const v=Z(b.position.x,-4.5+.7,I.court.halfWidth-.7),w=u*.92;this.steerToWorld(a,v,w,u,l,.2);const x=Math.hypot(a.position.x-v,a.position.z-w),E=Math.abs(e.ball.position.z)<3.4&&e.ball.position.y>2.2&&(e.ball.velocity.z*u>3.5||b.position.y>.45&&Math.abs(e.ball.position.z)>.25);x<1.15&&E&&a.isGrounded&&(l.jump=!0),i.set(a.id,l);continue}if(_&&(m||g)){if(e.ball.lastTouchedByTeam!==a.team&&!y.inBounds&&(Math.abs(y.landingPos.x)>I.court.halfWidth+1.1||Math.abs(y.landingPos.z)>I.court.halfLength+1.1)&&e.config.difficulty!=="easy"){a.aiState="leave_out",this.steerToWorld(a,f.x*u,f.zDist*u,u,l,.4),i.set(a.id,l);continue}this.driveDesignatedPlay(e,a,c,l,u,d,h)}else{const v=e.currentSideTeam===a.team?e.teamTouchCount:0;let w=f.x*u,x=f.zDist*u;(m||g)&&e.config.teamFormat>=2?v===0&&f.zDist<3.5?(a.aiState="support_set",w=Z(f.x*u*.35,-1.6,1.6),x=u*1.9):v===1?(a.aiState="support_attack",w=f.x===0?-1.8*u:f.x*u,x=u*2.4):(a.aiState="cover",x=u*Math.max(3.2,f.zDist)):(a.aiState="defend",w=Z(f.x*u+e.ball.position.x*.18,-4.5+.6,I.court.halfWidth-.6),x=f.zDist*u),this.steerToWorld(a,w,x,u,l,.35)}i.set(a.id,l)}return i}selectDesignatedPlayer(e,t){const i=e.teamSides[t],s=e.ball.prediction,o=sn(e.ball.position.z)===i,r=s.willLand&&s.landingSide===i;if(!o&&!r)return null;const a=s.willLand?s.landingPos.x:e.ball.position.x,c=s.willLand?s.landingPos.z:e.ball.position.z,l=e.players.filter(f=>f.team===t),u=e.currentSideTeam===t?e.lastTouchPlayerId:null;let d=null,h=1/0;for(const f of l){if(f.id===u&&l.length>1)continue;const p=Math.hypot(f.position.x-a,f.position.z-c),y=f.controller!=="bot"?-.65:0,g=f.diveRecoveryTimer>.1?3.5:0,m=p+y+g;(m<h-1e-6||Math.abs(m-h)<=1e-6&&d!==null&&f.id<d)&&(h=m,d=f.id)}return d}findOpponentNetAttacker(e,t,i){if(!(sn(e.ball.position.z)===i))return null;for(const o of e.players)if(o.team===t&&Math.abs(o.position.z)<=3.1&&Zn(o.position,e.ball.position)<3.2&&(!o.isGrounded||e.ball.position.y>2.5))return o;return null}driveDesignatedPlay(e,t,i,s,o,r,a){const c=I.ai[e.config.difficulty],l=e.ball,u=l.prediction,d=e.currentSideTeam===t.team?e.teamTouchCount:0,h=e.config.teamFormat,f=this.findOpenCourtAim(e,r,o,a,c.aimJitter);s.aimX=f.aimX,s.aimDepth=f.aimDepth;const p=l.isServeBall&&l.crossedNetSinceServe&&l.lastTouchedByTeam!==t.team,y=!p&&(h===1||d>=2),g=!p&&!y&&d===1;let m=i.knownBallX,_=i.knownBallZ;if(y){const x=Z(u.timeToLand-.34,.05,1.4),E=cu(l,x);sn(E.z)===o&&(m=E.x,_=E.z)}else if(g){const x=Z(u.timeToLand-.2,.05,1.4),E=cu(l,x);sn(E.z)===o&&(m=E.x,_=E.z)}_=o===1?Math.max(.7,_):Math.min(-.7,_),t.aiState=y?"attack":g?"set":"receive",this.steerToWorld(t,m,_,o,s,.22);const b=Zn(t.position,l.position),v=l.position.y,w=l.velocity.y<1.2;if(t.isGrounded&&t.diveCooldownTimer<=0&&u.willLand&&u.timeToLand<.42&&b>1.85&&b<3.6&&v<1.85&&this.pseudoRand(e.tick+t.slotIndex*7)<c.diveChance){s.dive=!0;return}if(y){const x=Math.abs(_)<=3.6,E=Math.hypot(t.position.x-m,t.position.z-_);if(x&&t.isGrounded&&E<1.55&&u.timeToLand>.28&&u.timeToLand<.72&&v>2&&(s.jump=!0),!t.isGrounded&&b<=I.touch.airReach*.96){const A=t.position.y+I.player.height+.55,S=.5+i.plannedErrorOffset*.8;if(Math.abs(v-A)<=S||v<A){this.hasBlockerInFront(e,r,t.position.x)&&e.config.difficulty!=="easy"&&this.pseudoRand(e.tick)<.35?s.secondaryAction=!0:s.primaryAction=!0;return}}t.isGrounded&&b<=I.touch.groundReach*.95&&v<=2.35&&w&&(s.primaryAction=!0)}else if(g){const E=e.players.filter(z=>z.team===t.team&&z.id!==t.id).sort((z,O)=>Math.abs(z.position.z)-Math.abs(O.position.z))[0],A=I.court,S=I.touch.set,M=E?Z(E.position.x,-4.5+.7,A.halfWidth-.7):0,R=E?Z(Math.abs(E.position.z)*.55+.75,S.minNetZ,3.2):S.targetNetZ;s.setTargetX=Z(M/(A.halfWidth-.4)*o,-1,1),s.setTargetZ=Z((R-S.minNetZ)/(S.maxOwnZ-S.minNetZ),0,1);const N=E?Math.hypot(E.position.x-M,Math.abs(E.position.z)-R):2,k=Z(.35+N*.14+(i.plannedErrorOffset-.2)*.2,.25,.85),V=S.idealHeight+(i.plannedErrorOffset-.25)*.6;b<=I.touch.groundReach*.94&&v<=Math.max(2.35,V+.4)&&(w||v<1.65)?t.setCharging?s.secondaryHeld=!1:s.secondaryAction=!0:(u.willLand&&u.timeToLand<.75&&(!t.setCharging||t.setCharge<k)||t.setCharging&&t.setCharge>=k)&&(s.secondaryHeld=!0)}else{const x=I.touch.bump.idealHeight+(i.plannedErrorOffset-.2)*.55;b<=I.touch.groundReach*.95&&v<=Math.max(1.9,x+.45)&&(w||v<1.2)&&(s.primaryAction=!0)}}driveBotServeReady(e,t,i,s,o,r,a){const c=I.ai[e.config.difficulty],l=ut(t.team);if(t.aiState="serve",!e.serveCharging&&i.serveWaitTimer>0){if(i.serveWaitTimer>=.7){const u=this.findOpenCourtAim(e,l,o,r,c.aimJitter);i.serveAimX=u.aimX,i.serveAimDepth=u.aimDepth,i.serveUseJump=this.pseudoRand(e.tick+e.score.A*7+e.score.B*13)<c.jumpServeChance;const d=(this.pseudoRand(e.tick*5)-.5)*(.34-c.perfectChance*.26);i.serveTargetCharge=Z(I.serve.sweetSpotCenter+d,.45,.96)}i.serveWaitTimer-=a,s.aimX=i.serveAimX,s.aimDepth=i.serveAimDepth;return}if(s.aimX=i.serveAimX,s.aimDepth=i.serveAimDepth,i.serveUseJump){const u=I.court,d=u.halfWidth+u.serveZoneExtraX;s.setTargetX=Z(t.position.x/d*o,-1,1),s.setTargetZ=.28;const h=Z(.55+c.perfectChance*.4,.45,.94);!e.serveTossCharging||e.serveTossHeight<h?s.secondaryHeld=!0:(s.secondaryHeld=!1,i.serveWaitTimer=.85);return}e.serveCharge<i.serveTargetCharge?s.primaryHeld=!0:(s.primaryHeld=!1,i.serveWaitTimer=.85)}driveBotServeToss(e,t,i,s,o){t.aiState="jump_serve",s.aimX=i.serveAimX,s.aimDepth=i.serveAimDepth;const r=e.ball,a=I.court.halfLength+.35;let c=r.position.z+o*.45;t.isGrounded&&(c=o===1?Math.max(a,c):Math.min(-a,c)),this.steerToWorld(t,r.position.x,c,o,s,.25),t.isGrounded&&r.velocity.y<2&&r.position.y>2.5&&(s.jump=!0);const l=Zn(t.position,r.position);(!t.isGrounded&&l<I.touch.airReach&&r.position.y<3.9&&r.velocity.y<.8||t.isGrounded&&l<I.touch.groundReach&&r.position.y<1.8&&r.velocity.y<0)&&(s.primaryAction=!0)}findOpenCourtAim(e,t,i,s,o){const r=I.court,a=e.players.filter(v=>v.team===t);let c=0,l=5.5,u=-1;const d=[-3.2,-1.5,0,1.5,3.2],h=[2.6,5,7.6];for(const v of d)for(const w of h){const x=s*w;let E=1/0;for(const S of a){const M=Math.hypot(S.position.x-v,S.position.z-x);M<E&&(E=M)}const A=this.pseudoRand(e.tick*.13+v*3.1+w*7.7)*.8;E+A>u&&(u=E+A,c=v,l=w)}const f=(this.pseudoRand(e.tick*1.9+5)-.5)*2*o,p=(this.pseudoRand(e.tick*2.3+9)-.5)*2*o,y=Z(c+f,-4.5+.5,r.halfWidth-.5),g=Z(l+p,2,r.halfLength-.5),m=Z(y/(r.halfWidth+1.35)*i,-1,1),b=Z((g-1.8)/(r.halfLength+1.4-1.8),0,1)*2-1;return{aimX:m,aimDepth:b}}hasBlockerInFront(e,t,i){for(const s of e.players)if(s.team===t&&s.isBlocking&&Math.abs(s.position.x-i)<1.35)return!0;return!1}steerToWorld(e,t,i,s,o,r){e.aiTargetX=t,e.aiTargetZ=i;const a=t-e.position.x,c=i-e.position.z,l=Math.hypot(a,c);if(l<=r){o.moveX=0,o.moveZ=0;return}const u=a/l,d=c/l,h=Z(l/1.1,.35,1);o.moveX=Z(u*s*h,-1,1),o.moveZ=Z(-d*s*h,-1,1)}}function fu(n){return{...n,position:{...n.position},velocity:{...n.velocity},setAimTarget:{...n.setAimTarget}}}function Op(n){return{...n,controller:"local",position:{...n.position},velocity:{...n.velocity},primaryBufferTimer:0,secondaryBufferTimer:0,setChargeDir:1,releasedSetPower:n.setCharge||.45,setAimTarget:{...n.setAimTarget},carryContactTimer:0}}class zp{predicted;pending=[];recentHistory=[];nextSeq=0;lastErrorMeters=0;lastAuthPos=null;lastAckedSeq=-1;constructor(e){this.predicted=fu(e),this.predicted.controller="local"}reset(e){this.predicted=fu(e),this.predicted.controller="local",this.pending=[],this.recentHistory=[],this.nextSeq=0,this.lastErrorMeters=0,this.lastAuthPos={...e.position},this.lastAckedSeq=-1}getPredictedPlayer(){return this.predicted}getPendingCount(){return this.pending.length}predictTick(e,t,i,s){const o={seq:this.nextSeq++,tick:t,input:{...e}};this.pending.push(o),this.pending.length>90&&this.pending.shift(),this.recentHistory.push(o);const r=I.net.redundantInputs;for(;this.recentHistory.length>r;)this.recentHistory.shift();return Lo(this.predicted,o.input,i,{courtSide:s.courtSide,speedMultiplier:1,restrictBehindBaseline:s.restrictBehindBaseline,freezeMovement:s.freezeMovement}),{command:o,redundantBatch:this.recentHistory.map(a=>({seq:a.seq,tick:a.tick,input:{...a.input}}))}}reconcile(e,t,i,s){this.lastAuthPos={...e.position},t>this.lastAckedSeq&&(this.lastAckedSeq=t),this.pending=this.pending.filter(u=>u.seq>t);const o=Op(e);for(const u of this.pending)Lo(o,u.input,i,{courtSide:s.courtSide,speedMultiplier:1,restrictBehindBaseline:s.restrictBehindBaseline,freezeMovement:s.freezeMovement});const r=Tl(this.predicted.position,o.position);this.lastErrorMeters=r;const{reconcileIgnoreError:a,reconcileSmoothFactor:c,reconcileSnapThreshold:l}=I.net;r>=l||s.freezeMovement?this.predicted=o:r>a&&(this.predicted.position.x=Rt(this.predicted.position.x,o.position.x,c),this.predicted.position.y=Rt(this.predicted.position.y,o.position.y,c),this.predicted.position.z=Rt(this.predicted.position.z,o.position.z,c),this.predicted.velocity={...o.velocity},this.predicted.isGrounded=o.isGrounded,this.predicted.diveTimer=o.diveTimer,this.predicted.diveRecoveryTimer=o.diveRecoveryTimer,this.predicted.diveCooldownTimer=o.diveCooldownTimer,this.predicted.touchCooldown=o.touchCooldown,this.predicted.isBlocking=o.isBlocking),this.predicted.name=e.name,e.actionAnimTimer>this.predicted.actionAnimTimer&&(this.predicted.lastAction=e.lastAction,this.predicted.actionAnimTimer=e.actionAnimTimer)}}function ro(n,e,t){return{x:Rt(n.x,e.x,t),y:Rt(n.y,e.y,t),z:Rt(n.z,e.z,t)}}function Fp(n,e,t){let i=e-n;for(;i>Math.PI;)i-=Math.PI*2;for(;i<-Math.PI;)i+=Math.PI*2;return n+i*t}class Hp{buffer=[];maxSize=24;interpDelayMs=I.net.interpDelayMs;maxExtrapSec=I.net.maxBallExtrapSnapshots/I.net.snapshotRateHz;reset(){this.buffer.length=0}push(e,t,i){this.buffer.length>0&&e<=this.buffer[this.buffer.length-1].tick||(this.buffer.push({receivedAtMs:i,tick:e,state:t}),this.buffer.length>this.maxSize&&this.buffer.shift())}getLatest(){return this.buffer.length>0?this.buffer[this.buffer.length-1]:null}getCount(){return this.buffer.length}applyInterpolated(e,t,i){if(this.buffer.length===0)return e;const s=this.buffer[this.buffer.length-1],o=t-this.interpDelayMs;let r=this.buffer[0],a=s,c=1,l=0;if(this.buffer.length===1||o<=this.buffer[0].receivedAtMs)r=this.buffer[0],a=this.buffer[0],c=0;else if(o>=s.receivedAtMs)r=s,a=s,c=1,l=Z((o-s.receivedAtMs)/1e3,0,this.maxExtrapSec);else for(let v=0;v<this.buffer.length-1;v++){const w=this.buffer[v],x=this.buffer[v+1];if(o>=w.receivedAtMs&&o<=x.receivedAtMs){r=w,a=x;const E=Math.max(1,x.receivedAtMs-w.receivedAtMs);c=Z((o-w.receivedAtMs)/E,0,1);break}}const u=r.state,d=a.state,h=s.state,f=ro(u.ball.position,d.ball.position,c),p=ro(u.ball.velocity,d.ball.velocity,c),y=ro(u.ball.spin,d.ball.spin,c);l>.001&&h.ball.inPlay&&Ai(f,p,l);const g={position:f,velocity:p,spin:y,inPlay:h.ball.inPlay,lastTouchedByTeam:h.ball.lastTouchedByTeam,lastTouchedByPlayerId:h.ball.lastTouchedByPlayerId,lastTouchType:h.ball.lastTouchType,crossedNetSinceServe:h.ball.crossedNetSinceServe,isServeBall:h.ball.isServeBall,simultaneousNetContest:h.ball.simultaneousNetContest??!1,prediction:e.ball.prediction};g.prediction=ft(g);const m=new Map;for(const v of u.players)m.set(v.id,v);const _=new Map;for(const v of d.players)_.set(v.id,v);const b=h.players.map(v=>{const w=m.get(v.id)??v,x=_.get(v.id)??v,E=v.id===i;return{id:v.id,name:v.name,team:v.team,slotIndex:v.slotIndex,controller:E?"local":v.controller,position:ro(w.position,x.position,c),velocity:ro(w.velocity,x.velocity,c),facingYaw:Fp(w.facingYaw,x.facingYaw,c),isGrounded:x.isGrounded,diveTimer:Rt(w.diveTimer,x.diveTimer,c),diveRecoveryTimer:Rt(w.diveRecoveryTimer,x.diveRecoveryTimer,c),diveCooldownTimer:v.diveCooldownTimer,diveDirX:x.diveDirX,diveDirZ:x.diveDirZ,touchCooldown:v.touchCooldown,primaryBufferTimer:0,secondaryBufferTimer:0,setCharging:v.setCharging,setCharge:v.setCharge,setChargeDir:1,releasedSetPower:v.setCharge||.45,setAimTarget:{...v.setAimTarget},lastAction:x.lastAction,actionAnimTimer:Rt(w.actionAnimTimer,x.actionAnimTimer,c),isBlocking:x.isBlocking,isFrontRow:v.isFrontRow??!0,carryContactTimer:0,aiRole:v.aiRole,aiState:v.aiState,aiTargetX:v.aiTargetX,aiTargetZ:v.aiTargetZ}});return{...e,tick:h.tick,elapsedSec:h.elapsedSec,phase:h.phase,phaseTimer:h.phaseTimer,teamSides:{...h.teamSides},score:{...h.score},setsWon:{...h.setsWon},currentSet:h.currentSet,setHistory:h.setHistory.map(v=>({...v})),servingTeam:h.servingTeam,activeServerId:h.activeServerId,serveCharge:h.serveCharge,serveCharging:h.serveCharging,serveTossed:h.serveTossed,serveAimTarget:{...h.serveAimTarget},serveTossCharging:h.serveTossCharging??!1,serveTossHeight:h.serveTossHeight??0,serveTossTarget:h.serveTossTarget?{...h.serveTossTarget}:{...e.serveTossTarget},serveClockRemaining:h.serveClockRemaining??I.serve.serveShotClockSec,serveTossUsed:h.serveTossed,currentSideTeam:h.currentSideTeam,teamTouchCount:h.teamTouchCount,lastTouchPlayerId:h.lastTouchPlayerId,firstTouchHardDefenseWindow:0,players:b,ball:g,stats:{A:{...h.stats.A},B:{...h.stats.B}},spikeCharge:h.spikeCharge?{...h.spikeCharge,predictedLanding:{...h.spikeCharge.predictedLanding}}:null,postSpikeSlowMoTimer:h.postSpikeSlowMoTimer??0,incomingSpikeTarget:h.incomingSpikeTarget?{...h.incomingSpikeTarget,landingPos:{...h.incomingSpikeTarget.landingPos}}:null,winner:h.winner}}}class Gp{mode="offline";localPlayerId="A-0";sim;bots=new Bp;constructor(e){this.sim=new Up(e)}getLocalTeam(){return this.sim.getLocalPlayer(this.localPlayerId).team}setSpikeSlowMoEnabled(e){this.sim.spikeSlowMoEnabled=e}step(e,t,i=e){const s=new Map;s.set(this.localPlayerId,t);const o=this.bots.computeInputs(this.sim.state,e);for(const[r,a]of o)s.set(r,a);return this.sim.step(s,e,i)}getRenderState(){return this.sim.state}getNetDebugStats(){return null}restartRally(){return this.sim.restartRally()}dispose(){this.bots.reset()}}class Vp{mode="online";localPlayerId;netClient;snapshotBuffer=new Hp;predictor;baseState;localTick;serverTick;queuedEvents=[];lastKnownPhase;constructor(e,t,i,s){this.netClient=e,this.localPlayerId=t,this.baseState=structuredClone(i),this.localTick=s,this.serverTick=s,this.lastKnownPhase=i.phase;const o=this.baseState.players.find(r=>r.id===t)??this.baseState.players[0];this.predictor=new zp(o)}getLocalTeam(){return this.baseState.players.find(t=>t.id===this.localPlayerId)?.team??"A"}onSnapshot(e,t,i,s){this.serverTick=e,this.snapshotBuffer.push(e,i,s);const o=i.players.find(h=>h.id===this.localPlayerId);if(!o)return;const r=i.teamSides[o.team],a=i.phase==="serve_ready"&&i.activeServerId===this.localPlayerId,c=i.phase==="point_scored"||i.phase==="set_over"||i.phase==="match_over",l=i.spikeCharge?.useSlowMo?I.touch.spike.spikeSlowMoTimeScale:1,u=1/I.tickRate*l,d=i.spikeCharge?.playerId===this.localPlayerId;i.phase==="serve_ready"&&this.lastKnownPhase!=="serve_ready"||d?this.predictor.reconcile(o,t,u,{courtSide:r,restrictBehindBaseline:a,freezeMovement:!0}):this.predictor.reconcile(o,t,u,{courtSide:r,restrictBehindBaseline:a,freezeMovement:c}),this.lastKnownPhase=i.phase}onEvents(e,t){for(const i of t)i.type==="touch"&&i.touch?this.baseState.lastTouchEvent=i.touch:i.type==="point"&&i.point&&(this.baseState.lastPointBanner=i.point),this.queuedEvents.push(i)}onMatchEnd(e){this.baseState=structuredClone(e)}step(e,t,i){this.localTick++;const s=this.snapshotBuffer.getLatest()?.state,o=s?.phase??this.baseState.phase,r=s?.teamSides??this.baseState.teamSides,a=s?.activeServerId??this.baseState.activeServerId,c=this.getLocalTeam(),l=r[c],u=o==="serve_ready"&&a===this.localPlayerId,d=o==="point_scored"||o==="set_over"||o==="match_over",{redundantBatch:h}=this.predictor.predictTick(t,this.localTick,e,{courtSide:l,restrictBehindBaseline:u,freezeMovement:d});this.netClient.sendInputs(h);const f=this.queuedEvents;return this.queuedEvents=[],f}getRenderState(e=performance.now()){const t=this.snapshotBuffer.applyInterpolated(this.baseState,e,this.localPlayerId),i=this.predictor.getPredictedPlayer(),s=t.players.findIndex(o=>o.id===this.localPlayerId);return s>=0&&(t.players[s]={...t.players[s],position:{...i.position},velocity:{...i.velocity},facingYaw:i.facingYaw,isGrounded:i.isGrounded,diveTimer:i.diveTimer,diveRecoveryTimer:i.diveRecoveryTimer,diveDirX:i.diveDirX,diveDirZ:i.diveDirZ,isBlocking:i.isBlocking,setCharging:i.setCharging,setCharge:i.setCharge,setChargeDir:i.setChargeDir,releasedSetPower:i.releasedSetPower,setAimTarget:{...i.setAimTarget}}),(t.phase==="serve_ready"||t.phase==="rally")&&(t.lastPointBanner=null),t}getNetDebugStats(){return{status:this.netClient.getStatus(),rttMs:this.netClient.rttMs,serverTick:this.serverTick,localTick:this.localTick,snapshotsPerSec:this.netClient.getSnapshotsPerSec(),avgPacketBytes:this.netClient.getAvgPacketBytes(),pendingInputs:this.predictor.getPendingCount(),predictionErrorMeters:this.predictor.lastErrorMeters,authGhostPos:this.predictor.lastAuthPos,simLatencyMs:this.netClient.simSettings.latencyMs,simLossPercent:this.netClient.simSettings.lossPercent}}restartRally(){return[]}dispose(){this.snapshotBuffer.reset(),this.queuedEvents=[]}}function Xi(n){switch(n){case"serve":return{activity:"serve",playerStartX:0,playerStartZ:9.5,ballStartX:.34,ballStartY:1.18,ballStartZ:9.06,tossHeight:.72,tossDirectionX:0,tossTargetX:0,tossTargetZ:9.15,servePower:.78};case"spike":return{activity:"spike",playerStartX:-1.6,playerStartZ:4.2,ballStartX:1.7,ballStartY:1.85,ballStartZ:1.5,tossHeight:.52,tossDirectionX:0,tossTargetX:-1.35,tossTargetZ:1.45,servePower:.75};case"set":return{activity:"set",playerStartX:0,playerStartZ:3.1,ballStartX:-2,ballStartY:1.55,ballStartZ:6.2,tossHeight:.55,tossDirectionX:0,tossTargetX:0,tossTargetZ:3.1,servePower:.6};case"receive":return{activity:"receive",playerStartX:0,playerStartZ:5.8,ballStartX:0,ballStartY:2.55,ballStartZ:-7.8,tossHeight:.5,tossDirectionX:0,tossTargetX:0,tossTargetZ:5.6,servePower:.65};case"free":return{activity:"free",playerStartX:0,playerStartZ:4.5,ballStartX:1.6,ballStartY:.24,ballStartZ:4.5,tossHeight:.55,tossDirectionX:0,tossTargetX:0,tossTargetZ:4,servePower:.72}}}class Wp{state;spikeSlowMoEnabled=!0;config;serveChargeDir=1;serveTossDir=1;holdingBall=!0;attempts=0;lastShotSummary=null;ballLandedRecorded=!1;constructor(e,t="serve"){this.config=Xi(t),this.state=this.createInitialState(e),this.setupCurrentActivity()}createInitialState(e){const t=e.trim()||"Jogador",i={id:"A-0",name:t,team:"A",slotIndex:0,controller:"local",position:ke(this.config.playerStartX,0,this.config.playerStartZ),velocity:ke(),facingYaw:Math.PI,isGrounded:!0,diveTimer:0,diveRecoveryTimer:0,diveCooldownTimer:0,diveDirX:0,diveDirZ:-1,touchCooldown:0,primaryBufferTimer:0,secondaryBufferTimer:0,setCharging:!1,setCharge:0,setChargeDir:1,releasedSetPower:.45,setAimTarget:ke(0,.04,I.touch.set.targetNetZ),lastAction:"none",actionAnimTimer:0,isBlocking:!1,isFrontRow:!0,carryContactTimer:0,aiRole:"Treino",aiState:"training",aiTargetX:0,aiTargetZ:4.5},s={position:ke(this.config.ballStartX,this.config.ballStartY,this.config.ballStartZ),velocity:ke(),spin:ke(),inPlay:!1,lastTouchedByTeam:"A",lastTouchedByPlayerId:"A-0",lastTouchType:null,crossedNetSinceServe:!1,isServeBall:!0,simultaneousNetContest:!1,prediction:{willLand:!1,landingPos:ke(),timeToLand:0,landingSide:1,inBounds:!0,hitsNet:!1,points:[]}};return{tick:0,elapsedSec:0,phase:"serve_ready",phaseTimer:0,config:{playerName:t,teamFormat:1,difficulty:"medium",pointsPerSet:15,bestOf:1,switchSides:!1},teamNames:{A:`Treino • ${t}`,B:"Quadra Livre"},teamSides:{A:1,B:-1},score:{A:0,B:0},setsWon:{A:0,B:0},currentSet:1,setHistory:[],servingTeam:"A",serverIndex:{A:0,B:0},activeServerId:"A-0",serveCharge:0,serveCharging:!1,serveTossed:!1,serveAimTarget:ke(0,0,-5.5),serveTossCharging:!1,serveTossHeight:this.config.tossHeight,serveTossTarget:ke(this.config.tossTargetX,.04,this.config.tossTargetZ),serveClockRemaining:I.serve.serveShotClockSec,serveTossUsed:!1,currentSideTeam:"A",teamTouchCount:0,lastTouchPlayerId:null,firstTouchHardDefenseWindow:0,players:[i],ball:s,stats:{A:{aces:0,attacks:0,blocks:0,errors:0},B:{aces:0,attacks:0,blocks:0,errors:0}},lastTouchEvent:null,lastPointBanner:null,spikeCharge:null,postSpikeSlowMoTimer:0,incomingSpikeTarget:null,lastSpikeDebug:null,winner:null}}getConfig(){return{...this.config}}getStatus(){return{activity:this.config.activity,attempts:this.attempts,holdingBall:this.holdingBall,lastShotSummary:this.lastShotSummary}}setActivity(e){return this.config=Xi(e),this.lastShotSummary=null,this.setupCurrentActivity(),[{type:"whistle"}]}updateConfig(e,t=!1){const i=this.config.activity;if(e.activity&&e.activity!==i)return this.config={...Xi(e.activity),...e},this.setupCurrentActivity(),[{type:"whistle"}];if(this.config=this.sanitizeConfig({...this.config,...e}),this.state.phase==="serve_ready"){const s=Z(this.config.tossTargetX+this.config.tossDirectionX*1.4,-6.1,I.court.halfWidth+I.court.serveZoneExtraX);this.state.serveTossTarget=ke(s,.04,this.config.tossTargetZ),this.state.serveTossCharging||(this.state.serveTossHeight=this.config.tossHeight)}return t?(this.setupCurrentActivity(),[{type:"whistle"}]):[]}restartServe(){if(this.config.activity!=="serve"){const e=Xi("serve");this.config=this.sanitizeConfig({...e,tossHeight:this.config.tossHeight,tossDirectionX:this.config.tossDirectionX,servePower:this.config.servePower})}return this.setupCurrentActivity(),[{type:"whistle"}]}restartDrill(){return this.setupCurrentActivity(),[{type:"whistle"}]}enterFreeMove(){return this.setActivity("free")}resetTraining(){return this.attempts=0,this.lastShotSummary=null,this.config=Xi("serve"),this.setupCurrentActivity(),[{type:"whistle"}]}toggleHoldBall(){const e=this.state,t=e.players[0];return e.spikeCharge=null,e.postSpikeSlowMoTimer=0,this.ballLandedRecorded=!1,this.holdingBall?(this.holdingBall=!1,e.phase="rally",e.serveCharging=!1,e.serveTossCharging=!1,e.ball.inPlay=!0,e.ball.position=ke(t.position.x,Math.max(.5,t.position.y+.9),t.position.z-.65),e.ball.velocity=ke(0,1.8,0),e.ball.prediction=ft(e.ball)):(this.holdingBall=!0,e.phase="serve_ready",e.serveCharging=!1,e.serveCharge=0,e.serveTossed=!1,e.serveTossCharging=!1,e.serveTossHeight=this.config.tossHeight,e.serveTossTarget=ke(Z(t.position.x+this.config.tossDirectionX*1.4,-5.2,5.2),.04,Z(t.position.z-.5,.85,13.5)),e.ball.inPlay=!1,e.ball.velocity=ke(),e.ball.spin=ke(),e.ball.position=ke(t.position.x+.34,t.position.y+1.18,t.position.z-.44),e.ball.prediction=ft(e.ball)),[]}launchConfiguredToss(){const e=this.state,t=e.players[0];!this.holdingBall&&e.phase!=="serve_ready"&&this.toggleHoldBall();const i=Z(this.config.tossTargetX+this.config.tossDirectionX*1.4,-6.1,I.court.halfWidth+I.court.serveZoneExtraX),s=this.config.activity==="serve"?Z(this.config.tossTargetZ,I.serve.tossMinZFromNet,I.court.serveLineZ+I.court.serveZoneDepth):Z(this.config.tossTargetZ,.85,13.5),o=ke(i,.04,s);return this.holdingBall=!1,this.ballLandedRecorded=!1,e.serveTossCharging=!1,e.serveTossHeight=this.config.tossHeight,e.serveTossTarget=o,e.phase=this.config.activity==="serve"?"serve_toss":"rally",e.serveTossed=this.config.activity==="serve",e.ball.inPlay=!0,e.ball.isServeBall=this.config.activity==="serve",e.ball.velocity=wo(e.ball.position,o,this.config.tossHeight),e.ball.spin={x:-(2.5+this.config.tossHeight*4),y:0,z:0},e.ball.prediction=ft(e.ball),t.lastAction="set",t.actionAnimTimer=.28,[]}sanitizeConfig(e){const t=I.court,i=t.serveLineZ+t.serveZoneDepth-.3;return{activity:e.activity,playerStartX:Z(e.playerStartX,-4.5-1,t.halfWidth+1),playerStartZ:Z(e.playerStartZ,.9,i),ballStartX:Z(e.ballStartX,-4.5-1,t.halfWidth+1),ballStartY:Z(e.ballStartY,I.ball.radius,6),ballStartZ:Z(e.ballStartZ,-9,i),tossHeight:Z(e.tossHeight,I.serve.tossMinHeightLevel,I.serve.tossMaxHeightLevel),tossDirectionX:Z(e.tossDirectionX,-1,1),tossTargetX:Z(e.tossTargetX,-4.5-1,t.halfWidth+1),tossTargetZ:Z(e.tossTargetZ,.85,i),servePower:Z(e.servePower,I.serve.minPower,I.serve.maxPower)}}setupCurrentActivity(){const e=this.state,t=e.players[0],i=this.config;t.position=ke(i.playerStartX,0,i.playerStartZ),t.velocity=ke(),t.facingYaw=Math.PI,t.isGrounded=!0,t.diveTimer=0,t.diveRecoveryTimer=0,t.diveCooldownTimer=0,t.touchCooldown=0,t.primaryBufferTimer=0,t.secondaryBufferTimer=0,t.setCharging=!1,t.setCharge=0,t.setChargeDir=1,t.releasedSetPower=.45,t.isBlocking=!1,t.isFrontRow=!0,t.carryContactTimer=0,t.lastAction="none",t.actionAnimTimer=0,e.spikeCharge=null,e.postSpikeSlowMoTimer=0,e.incomingSpikeTarget=null,e.lastPointBanner=null,e.teamTouchCount=0,e.lastTouchPlayerId=null,e.firstTouchHardDefenseWindow=0,e.serveCharge=0,e.serveCharging=!1,e.serveTossed=!1,e.serveTossCharging=!1,e.serveTossHeight=i.tossHeight,e.serveClockRemaining=I.serve.serveShotClockSec,e.serveTossUsed=!1,this.serveChargeDir=1,this.serveTossDir=1,this.ballLandedRecorded=!1;const s=Z(i.tossTargetX+i.tossDirectionX*1.4,-6.1,I.court.halfWidth+I.court.serveZoneExtraX);if(e.serveTossTarget=ke(s,.04,i.tossTargetZ),e.serveAimTarget=ke(Z(i.tossDirectionX*3.8,-4.4,4.4),.04,-5.6),i.activity==="serve")this.holdingBall=!0,e.phase="serve_ready",e.ball.position=ke(t.position.x+.34,1.18,t.position.z-.44),e.ball.velocity=ke(),e.ball.spin=ke(),e.ball.inPlay=!1,e.ball.isServeBall=!0,e.ball.crossedNetSinceServe=!1,e.ball.lastTouchedByTeam="A",e.ball.lastTouchedByPlayerId="A-0",e.ball.lastTouchType=null,e.ball.prediction=ft(e.ball);else if(i.activity==="spike"){this.holdingBall=!1,e.phase="rally";const o=ke(i.ballStartX,Math.max(1.2,i.ballStartY),i.ballStartZ),r=ke(Z(i.tossTargetX+i.tossDirectionX*1.5,-4.5+.5,I.court.halfWidth-.5),.04,Z(i.tossTargetZ,.85,4));e.ball.position=o,e.ball.velocity=wo(o,r,i.tossHeight),e.ball.spin=ke(-2.5,0,0),e.ball.inPlay=!0,e.ball.isServeBall=!1,e.ball.crossedNetSinceServe=!1,e.ball.lastTouchedByTeam="A",e.ball.lastTouchedByPlayerId=null,e.ball.lastTouchType="set",e.teamTouchCount=2,e.ball.prediction=ft(e.ball)}else if(i.activity==="set"){this.holdingBall=!1,e.phase="rally";const o=ke(i.ballStartX,Math.max(1,i.ballStartY),i.ballStartZ),r=ke(Z(i.playerStartX+i.tossDirectionX*.8,-4,4),1.85,Z(i.playerStartZ,1.2,8.2)),a=Rt(.95,1.65,i.tossHeight);e.ball.position=o,e.ball.velocity=qn(o,r,a,I.ball.gravity,I.ball.airDrag),e.ball.spin=ke(-2,0,0),e.ball.inPlay=!0,e.ball.isServeBall=!1,e.ball.crossedNetSinceServe=!1,e.ball.lastTouchedByTeam="A",e.ball.lastTouchedByPlayerId=null,e.ball.lastTouchType="bump",e.teamTouchCount=1,e.ball.prediction=ft(e.ball)}else if(i.activity==="receive"){this.holdingBall=!1,e.phase="rally";const o=ke(i.ballStartX,Math.max(1.8,i.ballStartY),Math.min(-2.5,i.ballStartZ)),r=Z(i.tossTargetX+i.tossDirectionX*2.4,-4.5+.5,I.court.halfWidth-.5),a=Z(i.tossTargetZ,2.2,I.court.halfLength-.6),c=Rt(1.85,.98,Z((i.servePower-.35)/.65,0,1)),l=qn(o,ke(r,I.ball.radius,a),c,I.ball.gravity,I.ball.airDrag);l.y=Math.max(l.y,4.2),e.ball.position=o,e.ball.velocity=l,e.ball.spin=ke(9,0,0),e.ball.inPlay=!0,e.ball.isServeBall=!0,e.ball.crossedNetSinceServe=!1,e.ball.lastTouchedByTeam="B",e.ball.lastTouchedByPlayerId=null,e.ball.lastTouchType="serve_underhand",e.teamTouchCount=0,e.ball.prediction=ft(e.ball)}else this.holdingBall=!1,e.phase="rally",e.ball.position=ke(i.ballStartX,i.ballStartY,i.ballStartZ),e.ball.velocity=ke(),e.ball.spin=ke(),e.ball.inPlay=!0,e.ball.isServeBall=!1,e.ball.crossedNetSinceServe=!1,e.ball.lastTouchedByTeam="A",e.ball.lastTouchedByPlayerId=null,e.ball.lastTouchType=null,e.teamTouchCount=0,e.ball.prediction=ft(e.ball)}step(e,t,i=t){const s=[],o=this.state,r=o.players[0];if(o.tick++,o.elapsedSec+=t,o.spikeCharge)return r.velocity.y-=I.player.gravity*.45*t,r.position.x+=r.velocity.x*t,r.position.y=Math.max(.55,r.position.y+r.velocity.y*t),r.position.z+=r.velocity.z*t,this.stepSpikeCharge(e,i,s),s;const a=this.config.activity==="serve"&&o.phase==="serve_ready";return Lo(r,e,t,{courtSide:1,speedMultiplier:1,restrictBehindBaseline:a}).startedDive&&s.push({type:"dive",position:{...r.position}}),o.phase==="serve_ready"?this.stepHoldingBall(e,t,s):o.phase==="serve_toss"?this.stepServeTossTraining(e,t,s):(o.postSpikeSlowMoTimer>0&&(o.postSpikeSlowMoTimer=Math.max(0,o.postSpikeSlowMoTimer-i)),this.stepFreePlayBall(e,t,s)),s}stepHoldingBall(e,t,i){const s=this.state,o=s.players[0],r=I.court,a=I.serve;s.ball.position.x=o.position.x+.34,s.ball.position.y=o.position.y+1.18+Math.sin(s.elapsedSec*4)*.03,s.ball.position.z=o.position.z-.44,s.ball.velocity=ke();const c=r.halfWidth+1.35,l=r.halfLength+1.4,u=Z(e.aimX*c,-c,c),d=Z((e.aimDepth+1)*.5,0,1);s.serveAimTarget={x:u,y:.04,z:-(1.8+d*(l-1.8))};const h=r.halfWidth+r.serveZoneExtraX,f=this.config.activity==="serve"?a.tossMinZFromNet:.85,p=r.serveLineZ+r.serveZoneDepth,y=Z(e.setTargetX*h,-h,h),g=Z(f+Z(e.setTargetZ,0,1)*(p-f),f,p);if(s.serveTossTarget={x:y,y:.04,z:g},e.secondaryHeld&&!s.serveCharging){s.serveTossCharging?(s.serveTossHeight+=this.serveTossDir*a.tossChargeRate*t,s.serveTossHeight>=a.tossMaxHeightLevel?(s.serveTossHeight=a.tossMaxHeightLevel,this.serveTossDir=-1):s.serveTossHeight<=a.tossMinHeightLevel&&(s.serveTossHeight=a.tossMinHeightLevel,this.serveTossDir=1)):(s.serveTossCharging=!0,s.serveTossHeight=a.tossMinHeightLevel,this.serveTossDir=1);return}else if(s.serveTossCharging&&!e.secondaryHeld){const m=Z(s.serveTossHeight,a.tossMinHeightLevel,a.tossMaxHeightLevel);this.holdingBall=!1,this.ballLandedRecorded=!1,s.serveTossCharging=!1,s.serveTossHeight=m,s.phase=this.config.activity==="serve"?"serve_toss":"rally",s.serveTossed=this.config.activity==="serve",s.ball.inPlay=!0,s.ball.isServeBall=this.config.activity==="serve",s.ball.velocity=wo(s.ball.position,s.serveTossTarget,m),s.ball.spin={x:-(2.5+m*4),y:0,z:0},s.ball.prediction=ft(s.ball),o.lastAction="set",o.actionAnimTimer=.28,o.secondaryBufferTimer=0;return}if(e.primaryHeld)s.serveCharging?(s.serveCharge+=this.serveChargeDir*a.chargeRate*t,s.serveCharge>=1?(s.serveCharge=1,this.serveChargeDir=-1):s.serveCharge<=.25&&(s.serveCharge=.25,this.serveChargeDir=1)):(s.serveCharging=!0,s.serveCharge=this.config.servePower,this.serveChargeDir=1);else if(s.serveCharging){const m=Z(s.serveCharge,a.minPower,a.maxPower),{velocity:_,grade:b,errorRatio:v}=ia(s.ball.position,s.serveAimTarget,m,s.tick);this.holdingBall=!1,this.ballLandedRecorded=!1,this.attempts++,s.ball.velocity=_,s.ball.spin={x:-7,y:0,z:0},s.ball.inPlay=!0,s.ball.lastTouchedByTeam="A",s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType="serve_underhand",s.ball.isServeBall=!0,s.ball.crossedNetSinceServe=!1,s.ball.prediction=ft(s.ball),s.phase="rally",s.serveCharging=!1,s.serveCharge=0,o.touchCooldown=I.player.touchActionCooldown,o.lastAction="serve_underhand",o.actionAnimTimer=.35;const w={tick:s.tick,playerId:o.id,playerName:o.name,team:"A",touchType:"serve_underhand",grade:b,errorRatio:v,position:{...s.ball.position}};s.lastTouchEvent=w,i.push({type:"touch",touch:w})}}stepServeTossTraining(e,t,i){const s=this.state,o=s.players[0],r=I.court,a=r.halfWidth+1.35,c=r.halfLength+1.4,l=Z(e.aimX*a,-a,a),u=Z((e.aimDepth+1)*.5,0,1);s.serveAimTarget={x:l,y:.04,z:-(1.8+u*(c-1.8))};const d=Ai(s.ball.position,s.ball.velocity,t);if(s.ball.prediction=ft(s.ball),o.secondaryBufferTimer=0,(e.primaryAction||o.primaryBufferTimer>0)&&o.touchCooldown<=0)if(o.isGrounded){if(Math.hypot(o.position.x-s.ball.position.x,o.position.z-s.ball.position.z)<=I.touch.groundReach&&s.ball.position.y<=I.touch.maxHeightGround){const p=Z(.45+s.serveTossHeight*.42,.35,.92),{velocity:y,grade:g,errorRatio:m}=ia(s.ball.position,s.serveAimTarget,p,s.tick);this.attempts++,this.ballLandedRecorded=!1,s.ball.velocity=y,s.ball.spin={x:-7,y:0,z:0},s.ball.lastTouchedByTeam="A",s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType="serve_underhand",s.ball.isServeBall=!0,s.ball.crossedNetSinceServe=!1,s.ball.prediction=ft(s.ball),s.phase="rally",s.serveTossed=!1,s.serveTossHeight=0,o.touchCooldown=I.player.touchActionCooldown,o.primaryBufferTimer=0,o.lastAction="serve_underhand",o.actionAnimTimer=.35;const _={tick:s.tick,playerId:o.id,playerName:o.name,team:"A",touchType:"serve_underhand",grade:g,errorRatio:m,position:{...s.ball.position}};s.lastTouchEvent=_,i.push({type:"touch",touch:_});return}}else{const f=sa(o,1,s.ball);if(!f.inRange)e.primaryAction&&(o.lastAction="spike",o.actionAnimTimer=.36,o.touchCooldown=.24,o.primaryBufferTimer=0,i.push({type:"spike_miss",playerId:o.id,playerName:o.name,grade:"miss",position:{...o.position}}));else{const p=Md(s.ball.position,o,1,e,s.serveTossHeight,f,s.tick);this.attempts++,this.ballLandedRecorded=!1,s.ball.velocity=p.velocity,s.ball.spin=p.spin,s.ball.lastTouchedByTeam="A",s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType="serve_jump",s.ball.isServeBall=!0,s.ball.crossedNetSinceServe=!1,s.ball.prediction=ft(s.ball),s.phase="rally",s.serveTossed=!1,s.serveTossHeight=0,s.postSpikeSlowMoTimer=this.spikeSlowMoEnabled?I.touch.spike.postSpikeSlowMoDuration:0,o.touchCooldown=I.player.touchActionCooldown,o.primaryBufferTimer=0,o.lastAction="spike",o.actionAnimTimer=.45;const y={tick:s.tick,playerId:o.id,playerName:o.name,team:"A",touchType:"serve_jump",grade:f.grade,errorRatio:f.errorRatio,position:{...s.ball.position},timingOffsetSec:f.timingOffsetSec,power:p.power,speedKmh:p.speedKmh,goldBonus:p.goldBonus};s.lastTouchEvent=y,this.lastShotSummary=`Cortada de Saque • ${p.speedKmh} km/h (${p.predictedInBounds?"DENTRO":"FORA"})`,i.push({type:"touch",touch:y,intensity:Z(p.power,.35,1)});return}}d.hitGround&&(s.phase="rally",s.serveTossed=!1,s.serveTossHeight=0,this.lastShotSummary="Bola no chão — pressione R para reiniciar saque",i.push({type:"ground_bounce",position:{...s.ball.position},intensity:.4}))}stepFreePlayBall(e,t,i){const s=this.state,o=s.players[0],r=s.postSpikeSlowMoTimer>0?t*I.touch.spike.postSpikeSlowMoTimeScale:t,a=Ai(s.ball.position,s.ball.velocity,r);if(a.hitNet&&i.push({type:"net_hit",position:{...s.ball.position}}),a.crossedNet&&s.ball.isServeBall&&(s.ball.crossedNetSinceServe=!0),a.hitGround){s.postSpikeSlowMoTimer=0;const h=Math.abs(s.ball.velocity.y);if(h>.6&&i.push({type:"ground_bounce",position:{...s.ball.position},intensity:Z(h/10,.2,1)}),!this.ballLandedRecorded&&(s.ball.lastTouchType==="serve_underhand"||s.ball.lastTouchType==="serve_jump"||s.ball.lastTouchType==="spike"||s.ball.lastTouchType==="tip")){this.ballLandedRecorded=!0;const f=Ns(s.ball.position.x,s.ball.position.z),p=sn(s.ball.position.z)===-1;this.lastShotSummary=p?f?"✓ BOLA DENTRO NA QUADRA ADVERSÁRIA!":"Bola fora das linhas — pressione R para repetir":"Bola caiu no seu lado — pressione R para repetir"}}const c=I.touch.spike;if(!o.isGrounded&&Math.abs(o.position.z)<=c.attackNetZoneZ&&o.touchCooldown<=0&&(e.primaryAction||o.primaryBufferTimer>0)&&!e.secondaryAction&&o.secondaryBufferTimer<=0){const h=sa(o,1,s.ball);if(!h.inRange)e.primaryAction&&(o.lastAction="spike",o.actionAnimTimer=.34,o.touchCooldown=.24,o.primaryBufferTimer=0,i.push({type:"spike_miss",playerId:o.id,playerName:o.name,grade:"miss",position:{...o.position}}));else if(h.grade==="perfect"||h.grade==="good"){const f=Ci(o,1);s.ball.position={...f},s.ball.velocity=ke(),o.primaryBufferTimer=0,o.lastAction="spike",o.actionAnimTimer=.45;const p=this.spikeSlowMoEnabled,y=p?c.spikeSlowMoDuration:c.spikeNoSlowMoDuration,g=.05,m=wi(f,1,e,h.grade,g,s.tick);s.spikeCharge={playerId:o.id,team:"A",grade:h.grade,timingOffsetSec:h.timingOffsetSec,realElapsedSec:0,durationSec:y,power:g,useSlowMo:p,hasGoldZone:h.grade==="perfect",predictedLanding:m.predictedLanding,predictedInBounds:m.predictedInBounds,predictedSpeedKmh:m.speedKmh},i.push({type:"spike_timing",playerId:o.id,playerName:o.name,grade:h.grade,position:{...f}});return}else{const f=wi(s.ball.position,1,e,"bad",.15,s.tick);this.applyTrainingSpike(o,"bad",h.timingOffsetSec,h.errorRatio,.15,f,i);return}}const u=this.config.activity==="set"?1:this.config.activity==="receive"?0:this.config.activity==="spike"?2:0,d=Sd(o,e,1,s.ball,[o],u,3,s.tick,!1);if(d){this.attempts++,this.ballLandedRecorded=!1,s.postSpikeSlowMoTimer=0,s.ball.velocity=d.newVelocity,s.ball.spin=d.newSpin,s.ball.lastTouchedByTeam="A",s.ball.lastTouchedByPlayerId=o.id,s.ball.lastTouchType=d.touchType,s.ball.isServeBall=!1,s.ball.prediction=ft(s.ball),o.touchCooldown=I.player.touchActionCooldown,o.primaryBufferTimer=0,o.secondaryBufferTimer=0,o.lastAction=d.touchType,o.actionAnimTimer=.36;const h={tick:s.tick,playerId:o.id,playerName:o.name,team:"A",touchType:d.touchType,grade:d.grade,errorRatio:d.errorRatio,position:{...s.ball.position}};s.lastTouchEvent=h,i.push({type:"touch",touch:h});return}s.ball.prediction=ft(s.ball)}stepSpikeCharge(e,t,i){const s=this.state,o=s.spikeCharge;if(!o)return;const r=s.players[0];o.realElapsedSec=Math.min(o.durationSec,o.realElapsedSec+t),o.power=Z(o.realElapsedSec/o.durationSec,.05,1);const a=Ci(r,1);s.ball.position={...a},s.ball.velocity=ke();const c=wi(a,1,e,o.grade,o.power,s.tick);o.predictedLanding=c.predictedLanding,o.predictedInBounds=c.predictedInBounds,o.predictedSpeedKmh=c.speedKmh;const l=!e.primaryHeld&&o.realElapsedSec>=.035,u=o.realElapsedSec>=o.durationSec;if(l||u){const d=Z(Math.abs(o.timingOffsetSec)/.2,0,1);s.spikeCharge=null,this.applyTrainingSpike(r,o.grade,o.timingOffsetSec,d,o.power,c,i)}}applyTrainingSpike(e,t,i,s,o,r,a){const c=this.state;this.attempts++,this.ballLandedRecorded=!1,c.ball.velocity=r.velocity,c.ball.spin=r.spin,c.ball.lastTouchedByTeam="A",c.ball.lastTouchedByPlayerId=e.id,c.ball.lastTouchType="spike",c.ball.isServeBall=!1,c.ball.prediction=ft(c.ball),c.postSpikeSlowMoTimer=this.spikeSlowMoEnabled?I.touch.spike.postSpikeSlowMoDuration:0,e.touchCooldown=I.player.touchActionCooldown,e.primaryBufferTimer=0,e.secondaryBufferTimer=0,e.lastAction="spike",e.actionAnimTimer=.42,c.lastSpikeDebug={timingOffsetSec:i,grade:t,power:o,goldBonus:r.goldBonus,speedKmh:r.speedKmh,speedMs:r.speedMs,predictedLanding:r.predictedLanding,predictedInBounds:r.predictedInBounds};const l={tick:c.tick,playerId:e.id,playerName:e.name,team:"A",touchType:"spike",grade:t,errorRatio:s,position:{...c.ball.position},timingOffsetSec:i,power:o,speedKmh:r.speedKmh,goldBonus:r.goldBonus};c.lastTouchEvent=l,this.lastShotSummary=`Cortada • ${r.speedKmh} km/h (${r.predictedInBounds?"DENTRO":"FORA"})`,a.push({type:"touch",touch:l,intensity:Z(o,.25,1)})}}class $p{mode="training";localPlayerId="A-0";sim;constructor(e,t="serve"){this.sim=new Wp(e,t)}getLocalTeam(){return"A"}setSpikeSlowMoEnabled(e){this.sim.spikeSlowMoEnabled=e}getConfig(){return this.sim.getConfig()}getStatus(){return this.sim.getStatus()}setActivity(e){return this.sim.setActivity(e)}updateConfig(e,t=!1){return this.sim.updateConfig(e,t)}restartServe(){return this.sim.restartServe()}restartDrill(){return this.sim.restartDrill()}enterFreeMove(){return this.sim.enterFreeMove()}resetTraining(){return this.sim.resetTraining()}toggleHoldBall(){return this.sim.toggleHoldBall()}launchConfiguredToss(){return this.sim.launchConfiguredToss()}step(e,t,i=e){return this.sim.step(t,e,i)}getRenderState(){return this.sim.state}getNetDebugStats(){return null}restartRally(){return this.sim.restartDrill()}dispose(){}}const Td="vwyf_player_name",pu="vwyf_client_id",wd="vwyf_settings",Ed="vwyf_character_appearance",ao={volume:.7,sensitivity:1,quality:"high",spikeSlowMo:!0},Ad=[{label:"Porcelana",hex:"#fde2cc"},{label:"Claro",hex:"#f7cfa8"},{label:"Dourado",hex:"#f2c29b"},{label:"Bronzeado",hex:"#e0a97e"},{label:"Caramelo",hex:"#c68652"},{label:"Moreno",hex:"#9e6238"},{label:"Escuro",hex:"#734224"},{label:"Ébano",hex:"#4e2b18"}],Cd=[{label:"Preto",hex:"#1c1917"},{label:"Castanho",hex:"#54351f"},{label:"Loiro",hex:"#d8a846"},{label:"Ruivo",hex:"#b54524"},{label:"Branco",hex:"#f1f3f5"},{label:"Cinza",hex:"#868e96"},{label:"Azul",hex:"#228be6"},{label:"Rosa",hex:"#e64980"}],Pd=[{label:"Castanho",hex:"#3d2514"},{label:"Preto",hex:"#14171f"},{label:"Azul",hex:"#1c7ed6"},{label:"Verde",hex:"#2f9e44"},{label:"Âmbar",hex:"#c87f1e"},{label:"Cinza",hex:"#6c7a89"}],On=[{label:"Verde Praia",hex:"#0ca678"},{label:"Azul Oceano",hex:"#1c7ed6"},{label:"Laranja Sol",hex:"#f76707"},{label:"Vermelho",hex:"#e03131"},{label:"Amarelo",hex:"#ffd43b"},{label:"Roxo",hex:"#7950f2"},{label:"Rosa",hex:"#f06595"},{label:"Turquesa",hex:"#15aabf"},{label:"Branco",hex:"#f8f9fa"},{label:"Marinho",hex:"#162b4d"},{label:"Grafite",hex:"#2b2d42"},{label:"Preto",hex:"#14161c"}],It={skinColor:"#f2c29b",hairStyle:"short",hairColor:"#1c1917",eyeColor:"#3d2514",eyebrowStyle:"natural",topStyle:"volleyball_jersey",topColor:"#0ca678",topAccentColor:"#ffe066",jerseyNumber:1,bottomStyle:"volleyball_shorts",bottomColor:"#162b4d",shoeStyle:"sneaker",shoeColor:"#f8f9fa",headAccessory:"headband",accessoryColor:"#ffe066",wristbands:"both",socks:"short"},Rd=["short","medium","long","spiky","buzz","wavy","curly"],Ld=["natural","thick","arched","determined"],Id=["volleyball_jersey","tank_top","short_sleeve","sport_shirt"],Dd=["volleyball_shorts","sport_shorts","striped_shorts"],kd=["sneaker","flip_flop","barefoot"],Nd=["none","headband","cap","visor"],Ud=["none","both","right"],Bd=["none","short","long"];function mi(n,e){return typeof n=="string"&&/^#[0-9a-fA-F]{6}$/.test(n)?n:e}function gi(n,e,t){return typeof n=="string"&&e.includes(n)?n:t}function Od(n){if(!n||typeof n!="object")return{...It};const e=typeof n.jerseyNumber=="number"&&Number.isFinite(n.jerseyNumber)?Math.max(1,Math.min(99,Math.round(n.jerseyNumber))):It.jerseyNumber,t=n.shoeStyle,i=t==="sneaker_classic"||t==="sneaker_pro"||t==="sneaker_runner"?"sneaker":t;return{skinColor:mi(n.skinColor,It.skinColor),hairStyle:gi(n.hairStyle,Rd,It.hairStyle),hairColor:mi(n.hairColor,It.hairColor),eyeColor:mi(n.eyeColor,It.eyeColor),eyebrowStyle:gi(n.eyebrowStyle,Ld,It.eyebrowStyle),topStyle:gi(n.topStyle,Id,It.topStyle),topColor:mi(n.topColor,It.topColor),topAccentColor:mi(n.topAccentColor,It.topAccentColor),jerseyNumber:e,bottomStyle:gi(n.bottomStyle,Dd,It.bottomStyle),bottomColor:mi(n.bottomColor,It.bottomColor),shoeStyle:gi(i,kd,It.shoeStyle),shoeColor:mi(n.shoeColor,It.shoeColor),headAccessory:gi(n.headAccessory,Nd,It.headAccessory),accessoryColor:mi(n.accessoryColor,It.accessoryColor),wristbands:gi(n.wristbands,Ud,It.wristbands),socks:gi(n.socks,Bd,It.socks)}}function Zp(n=Math.random){const e=t=>t[Math.floor(n()*t.length)%t.length];return{skinColor:e(Ad).hex,hairStyle:e(Rd),hairColor:e(Cd).hex,eyeColor:e(Pd).hex,eyebrowStyle:e(Ld),topStyle:e(Id),topColor:e(On).hex,topAccentColor:e(On).hex,jerseyNumber:1+Math.floor(n()*99),bottomStyle:e(Dd),bottomColor:e(On).hex,shoeStyle:e(kd),shoeColor:e(On).hex,headAccessory:e(Nd),accessoryColor:e(On).hex,wristbands:e(Ud),socks:e(Bd)}}function Xp(){try{const n=localStorage.getItem(Ed);return n?Od(JSON.parse(n)):{...It}}catch{return{...It}}}function qp(n){try{localStorage.setItem(Ed,JSON.stringify(Od(n)))}catch{}}function jp(){try{const n=localStorage.getItem(pu)?.trim();if(n&&n.length>=8)return n;const e=typeof crypto<"u"&&typeof crypto.randomUUID=="function"?crypto.randomUUID():`cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,12)}`;return localStorage.setItem(pu,e),e}catch{return`cli_${Math.random().toString(36).slice(2,14)}`}}function mu(){try{return localStorage.getItem(Td)?.trim()??""}catch{return""}}function Yp(n){try{localStorage.setItem(Td,n.trim())}catch{}}function Jp(){try{const n=localStorage.getItem(wd);if(!n)return{...ao};const e=JSON.parse(n);return{volume:typeof e.volume=="number"?Math.max(0,Math.min(1,e.volume)):ao.volume,sensitivity:typeof e.sensitivity=="number"?Math.max(.3,Math.min(2,e.sensitivity)):ao.sensitivity,quality:e.quality==="low"||e.quality==="medium"||e.quality==="high"?e.quality:ao.quality,spikeSlowMo:!0}}catch{return{...ao}}}function Kp(n){try{localStorage.setItem(wd,JSON.stringify(n))}catch{}}class Qp{keys=new Set;mousePrimaryDown=!1;mouseSecondaryDown=!1;primaryLatch=!1;secondaryLatch=!1;jumpLatch=!1;diveLatch=!1;ndcX=0;ndcY=0;lastAim={aimX:0,aimDepth:.35,cursorWorldX:0,cursorWorldZ:-5};sensitivity=1;enabled=!1;aimProjector=null;targetEl;constructor(e){this.targetEl=e,window.addEventListener("keydown",this.onKeyDown),window.addEventListener("keyup",this.onKeyUp),window.addEventListener("blur",this.onBlur),this.targetEl.addEventListener("mousedown",this.onMouseDown),window.addEventListener("mouseup",this.onMouseUp),window.addEventListener("mousemove",this.onMouseMove),this.targetEl.addEventListener("contextmenu",this.onContextMenu)}setEnabled(e){this.enabled=e,e||this.resetStates()}setSensitivity(e){this.sensitivity=Z(e,.3,2)}setAimProjector(e){this.aimProjector=e}getLiveAim(){if(!this.enabled)return this.lastAim;if(this.aimProjector){const i=this.aimProjector(this.ndcX,this.ndcY,this.sensitivity);return this.lastAim={aimX:i.aimX,aimDepth:i.aimDepth,cursorWorldX:i.cursorWorldX,cursorWorldZ:i.cursorWorldZ},this.lastAim}const e=Z(this.ndcX*2.4*this.sensitivity,-1,1),t=Z(this.ndcY*2.2*this.sensitivity,-1,1);return this.lastAim={aimX:e,aimDepth:t,cursorWorldX:e*4.5,cursorWorldZ:-t*6},this.lastAim}resetStates(){this.keys.clear(),this.mousePrimaryDown=!1,this.mouseSecondaryDown=!1,this.primaryLatch=!1,this.secondaryLatch=!1,this.jumpLatch=!1,this.diveLatch=!1}sample(){if(!this.enabled)return{moveX:0,moveZ:0,jump:!1,dive:!1,primaryAction:!1,primaryHeld:!1,secondaryAction:!1,secondaryHeld:!1,aimX:0,aimDepth:.35,setTargetX:0,setTargetZ:.12};let e=0,t=0;(this.keys.has("KeyA")||this.keys.has("ArrowLeft"))&&(e-=1),(this.keys.has("KeyD")||this.keys.has("ArrowRight"))&&(e+=1),(this.keys.has("KeyW")||this.keys.has("ArrowUp"))&&(t+=1),(this.keys.has("KeyS")||this.keys.has("ArrowDown"))&&(t-=1);const i=this.mousePrimaryDown||this.keys.has("KeyJ"),s=this.mouseSecondaryDown||this.keys.has("KeyK"),o=this.keys.has("Space"),r=this.aimProjector?this.aimProjector(this.ndcX,this.ndcY,this.sensitivity):{aimX:Z(this.ndcX*2.4*this.sensitivity,-1,1),aimDepth:Z(this.ndcY*2.2*this.sensitivity,-1,1),setTargetX:Z(this.ndcX*2*this.sensitivity,-1,1),setTargetZ:Z((1-this.ndcY)*.5,0,1),cursorWorldX:Z(this.ndcX*2.4*this.sensitivity,-1,1)*4.5,cursorWorldZ:-Z(this.ndcY*2.2*this.sensitivity,-1,1)*6};this.lastAim={aimX:r.aimX,aimDepth:r.aimDepth,cursorWorldX:r.cursorWorldX,cursorWorldZ:r.cursorWorldZ};const a={moveX:e,moveZ:t,jump:o||this.jumpLatch,dive:this.diveLatch,primaryAction:this.primaryLatch,primaryHeld:i,secondaryAction:this.secondaryLatch,secondaryHeld:s,aimX:r.aimX,aimDepth:r.aimDepth,setTargetX:r.setTargetX,setTargetZ:r.setTargetZ};return this.primaryLatch=!1,this.secondaryLatch=!1,this.jumpLatch=!1,this.diveLatch=!1,a}destroy(){window.removeEventListener("keydown",this.onKeyDown),window.removeEventListener("keyup",this.onKeyUp),window.removeEventListener("blur",this.onBlur),this.targetEl.removeEventListener("mousedown",this.onMouseDown),window.removeEventListener("mouseup",this.onMouseUp),window.removeEventListener("mousemove",this.onMouseMove),this.targetEl.removeEventListener("contextmenu",this.onContextMenu)}onKeyDown=e=>{if(!this.enabled)return;const t=e.target?.tagName;if(t==="INPUT"||t==="TEXTAREA")return;(e.code==="Space"||e.code==="ArrowUp"||e.code==="ArrowDown"||e.code==="ArrowLeft"||e.code==="ArrowRight")&&e.preventDefault();const i=this.keys.has(e.code);this.keys.add(e.code),i||(e.code==="KeyJ"&&(this.primaryLatch=!0),e.code==="KeyK"&&(this.secondaryLatch=!0),e.code==="Space"&&(this.jumpLatch=!0),(e.code==="ShiftLeft"||e.code==="ShiftRight")&&(this.diveLatch=!0))};onKeyUp=e=>{this.keys.delete(e.code)};onBlur=()=>{this.resetStates()};onMouseDown=e=>{this.enabled&&(e.button===0?(this.mousePrimaryDown=!0,this.primaryLatch=!0):e.button===2&&(this.mouseSecondaryDown=!0,this.secondaryLatch=!0))};onMouseUp=e=>{e.button===0?this.mousePrimaryDown=!1:e.button===2&&(this.mouseSecondaryDown=!1)};onMouseMove=e=>{if(!this.enabled)return;const t=this.targetEl.getBoundingClientRect(),i=Math.max(1,t.width),s=Math.max(1,t.height);this.ndcX=Z((e.clientX-t.left)/i*2-1,-1,1),this.ndcY=Z(1-(e.clientY-t.top)/s*2,-1,1)};onContextMenu=e=>{this.enabled&&e.preventDefault()}}const zd={encode(n){return JSON.stringify(n)},decode(n){let e,t;if(typeof n=="string")e=n,t=n.length;else if(n instanceof Uint8Array){if(t=n.byteLength,t>I.net.maxMessageBytes)return null;e=new TextDecoder().decode(n)}else{if(t=n.byteLength,t>I.net.maxMessageBytes)return null;e=new TextDecoder().decode(new Uint8Array(n))}if(t>I.net.maxMessageBytes)return null;try{return{data:JSON.parse(e),byteLength:t}}catch{return null}}};function em(n){return zd.encode(n)}function tm(n){return zd.decode(n)}function Mc(n){const e=Object.values(n).filter(i=>typeof i=="number");return Object.entries(n).filter(([i,s])=>e.indexOf(+i)===-1).map(([i,s])=>s)}function gu(n,e="|"){return n.map(t=>Wd(t)).join(e)}function Tc(n,e){return typeof e=="bigint"?e.toString():e}class nm{constructor(e){this._getter=e,this._value=void 0}get value(){const e=this._getter;return e!==void 0&&(this._value=e(),this._getter=void 0),this._value}}function ya(n){return new nm(n)}function im(n){return n==null}function wl(n){const e=n.startsWith("^")?1:0,t=n.endsWith("$")?n.length-1:n.length;return n.slice(e,t)}function sm(n,e){const t=n/e,i=Math.round(t),s=4*Number.EPSILON*Math.max(Math.abs(t),1);return Math.abs(t-i)<s?0:t-i}function Ni(n,e,t){Object.defineProperty(n,e,{value:t,writable:!0,enumerable:!0,configurable:!0})}function El(n){const e=Object.getOwnPropertyDescriptor(n,"shape");return e?.get?e.get.raw:e?.value}function hi(n){return El(n._zod.def)??n._zod.def.shape}function Fd(n,e,t){Object.defineProperty(n,e,{get(){const i=t();return Ni(this,e,i),i},enumerable:!0,configurable:!0})}function Hd(n,e,t){e in n?Ni(n,e,t):n[e]=t}function es(n,e,t,i){const s=hi(e);for(const o of t){const r=Object.getOwnPropertyDescriptor(s,o);r.enumerable&&(r.get?Fd(n,o,()=>{const a=e._zod.def.shape[o];return i?i(a,o):a}):Hd(n,o,i?i(r.value,o):r.value))}}function om(n,e){for(const t of Reflect.ownKeys(e)){const i=Object.getOwnPropertyDescriptor(e,t);i.enumerable&&(i.get?Fd(n,t,()=>e[t]):Hd(n,t,i.value))}}function Mn(...n){const e={};for(const t of n){const i=Object.getOwnPropertyDescriptors(t);Object.assign(e,i)}return Object.defineProperties({},e)}function rm(n){return JSON.stringify(n)}function am(n){return n.toLowerCase().trim().replace(/[^\w\s-]/g,"").replace(/[\s_-]+/g,"-").replace(/^-+|-+$/g,"")}const Gd="captureStackTrace"in Error?Error.captureStackTrace:(...n)=>{};function Io(n){return typeof n=="object"&&n!==null&&!Array.isArray(n)}const cm=ya(()=>{if(jn.jitless||typeof navigator<"u"&&navigator?.userAgent?.includes("Cloudflare"))return!1;try{const n=Function;return new n(""),!0}catch{return!1}});function Do(n){if(Io(n)===!1)return!1;const e=n.constructor;if(e===void 0||typeof e!="function")return!0;const t=e.prototype;return!(Io(t)===!1||Object.prototype.hasOwnProperty.call(t,"isPrototypeOf")===!1)}function Vd(n){return Do(n)?{...n}:Array.isArray(n)?[...n]:n instanceof Map?new Map(n):n instanceof Set?new Set(n):n}const lm=new Set(["string","number","symbol"]);function Hs(n){return n.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}function Ui(n,e,t){const i=new n._zod.constr(e??n._zod.def);return(!e||t?.parent)&&(i._zod.parent=n),i}function Oe(n){const e=n;if(!e)return{};if(typeof e=="string")return{error:()=>e};if(e?.message!==void 0){if(e?.error!==void 0)throw new Error("Cannot specify both `message` and `error` params");e.error=e.message}return delete e.message,typeof e.error=="string"?{...e,error:()=>e.error}:e}function Wd(n){return typeof n=="bigint"?n.toString()+"n":typeof n=="string"?`"${n}"`:`${n}`}function um(n){return Object.keys(n).filter(e=>n[e]._zod.optin!==void 0&&n[e]._zod.optout==="optional")}const $d={safeint:[Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER],int32:[-2147483648,2147483647],uint32:[0,4294967295],float32:[-34028234663852886e22,34028234663852886e22],float64:[-Number.MAX_VALUE,Number.MAX_VALUE]},hm={int64:[BigInt("-9223372036854775808"),BigInt("9223372036854775807")],uint64:[BigInt(0),BigInt("18446744073709551615")]};function dm(n,e){const t=n._zod.def,i=t.checks;if(i&&i.length>0)throw new Error(".pick() cannot be used on object schemas containing refinements");const o={};return es(o,n,_a(n,e)),Ui(n,Mn(t,{shape:o,checks:[]}))}function _a(n,e){const t=hi(n),i=[];for(const s of Reflect.ownKeys(e)){if(!Object.getOwnPropertyDescriptor(t,s)?.enumerable)throw new Error(`Unrecognized key: "${String(s)}"`);e[s]&&i.push(s)}return i}function fm(n,e){const t=n._zod.def,i=t.checks;if(i&&i.length>0)throw new Error(".omit() cannot be used on object schemas containing refinements");const o=new Set(_a(n,e)),r={};return es(r,n,Reflect.ownKeys(hi(n)).filter(a=>!o.has(a))),Ui(n,Mn(t,{shape:r,checks:[]}))}function pm(n,e){if(!Do(e))throw new Error("Invalid input to extend: expected a plain object");const t=n._zod.def.checks;if(t&&t.length>0){const s=hi(n);for(const o of Reflect.ownKeys(e))if(Object.getOwnPropertyDescriptor(s,o)!==void 0)throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.")}return Ui(n,Mn(n._zod.def,{shape:Zd(n,e)}))}function Zd(n,e){const t={};return es(t,n,Reflect.ownKeys(hi(n))),om(t,e),t}function mm(n,e){if(!Do(e))throw new Error("Invalid input to safeExtend: expected a plain object");return Ui(n,Mn(n._zod.def,{shape:Zd(n,e)}))}function gm(n,e){if(!e?._zod?.def)throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");if(n._zod.def.checks?.length)throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");const t={};es(t,n,Reflect.ownKeys(hi(n))),es(t,e,Reflect.ownKeys(hi(e)));const i=Mn(n._zod.def,{shape:t,get catchall(){return e._zod.def.catchall},checks:e._zod.def.checks??[]});return Ui(n,i)}function vu(n,e,t,i="partial"){const o=e._zod.def.checks;if(o&&o.length>0)throw new Error(`.${i}() cannot be used on object schemas containing refinements`);const a=t?new Set(_a(e,t)):void 0,c={};return es(c,e,Reflect.ownKeys(hi(e)),n&&((l,u)=>a&&!a.has(u)?l:new n({type:"optional",innerType:l}))),Ui(e,Mn(e._zod.def,{shape:c,checks:[]}))}function vm(n,e,t){const i=t?new Set(_a(e,t)):void 0,s={};return es(s,e,Reflect.ownKeys(hi(e)),(o,r)=>i&&!i.has(r)?o:new n({type:"nonoptional",innerType:o})),Ui(e,Mn(e._zod.def,{shape:s}))}function ri(n,e=0){if(n.aborted===!0)return!0;for(let t=e;t<n.issues.length;t++)if(n.issues[t]?.continue!==!0)return!0;return!1}function ym(n,e=0){if(n.aborted===!0)return!0;for(let t=e;t<n.issues.length;t++)if(n.issues[t]?.continue===!1)return!0;return!1}function Xd(n,e){return e.map(t=>{var i;return(i=t).path??(i.path=[]),t.path.unshift(n),t})}function co(n){return typeof n=="string"?n:n?.message}function yu(n){const e=[];for(const t of n??[]){const i=t._zod.def;if(!/_(length|size)$|_equals$/.test(i.check))break;const s=i.maximum??i.length??i.size;s>=0&&e.push([s,t])}return e}function wc(n,e,t){var i;for(let s=e;s<n.length;s++)(i=n[s]).schema??(i.schema=t)}function Ys(n,e,t){var i;const s=n.inst?._zod?.traits;s?.has("$ZodType")&&(s.has("$ZodCheck")?(i=n).schema??(i.schema=n.inst):n.schema=n.inst);const o=n.schema!==n.inst?n.schema?._zod.def?.error:void 0,r=n.message?n.message:co(n.inst?._zod.def?.error?.(n))??co(o?.(n))??co(e?.error?.(n))??co(t.customError?.(n))??co(t.localeError?.(n))??"Invalid input",a={};for(const c of Object.keys(n))c==="inst"||c==="schema"||c==="continue"||c==="input"||c==="__proto__"||(a[c]=n[c]);return a.path??(a.path=[]),a.message=r,e?.reportInput&&(a.input=n.input),a}const _m=/[\uD800-\uDBFF]/;function Al(n){const e=n.length;if(!_m.test(n))return e;let t=e;for(let i=0;i<e-1;i++)(n.charCodeAt(i)&64512)===55296&&(n.charCodeAt(i+1)&64512)===56320&&(t--,i++);return t}function Cl(n){return Array.isArray(n)?"array":typeof n=="string"?"string":"unknown"}function bm(n){const e=typeof n;switch(e){case"number":return Number.isNaN(n)?"nan":"number";case"object":{if(n===null)return"null";if(Array.isArray(n))return"array";const t=n;if(t&&Object.getPrototypeOf(t)!==Object.prototype&&"constructor"in t&&t.constructor)return t.constructor.name}}return e}function ko(...n){const[e,t,i]=n;return typeof e=="string"?{message:e,code:"custom",input:t,inst:i}:{...e}}function xm(n,e){for(const t in e){const i=Object.getOwnPropertyDescriptor(e,t);i.get?Object.defineProperty(n,t,{...i,enumerable:!1}):Sm(n,t,i.value)}}function Ii(n,e,t,i=!0){return Object.defineProperty(n,e,{configurable:!0,writable:!0,enumerable:i,value:t}),t}function qd(n,e,t){return Ii(n,e,t,!1)}function jd(n,e){for(const t in n){const i=n[t];Object.defineProperty(e,t,{configurable:!0,enumerable:!0,get(){return Ii(this,t,i(this))},set(s){Ii(this,t,s)}})}return e}function Sm(n,e,t){Object.defineProperty(n,e,{configurable:!0,get(){return this==null?t:Ii(this,e,t.bind(this))},set(i){Ii(this,e,i)}})}function Mm(n,e){const t=Object.getPrototypeOf(n);return e in t?void 0:t}let La,Mi=!1;const Tm={configurable:!0,get(){Mi=!0}};function vt(n,e,t){const i=Object.getPrototypeOf(n._zod);if(e in i&&La!==n._zod){La=void 0;return}La=n._zod,Object.defineProperty(i,e,{configurable:!0,get(){Object.defineProperty(this,e,Tm);const s=Mi;Mi=!1;try{const o=t(this);return Mi?delete this[e]:Object.defineProperty(this,e,{configurable:!0,writable:!0,value:o}),Mi=Mi||s,o}catch(o){throw delete this[e],Mi=Mi||s,o}},set(s){Object.defineProperty(this,e,{configurable:!0,writable:!0,value:s})}})}function wm(n,e,t,i){const s=Mm(n,e);s&&Object.defineProperty(s,e,{configurable:!0,get(){const o={configurable:!0,writable:!0,enumerable:i,value:void 0};return Object.defineProperty(this,e,o),o.value=t(this),Object.defineProperty(this,e,o),o.value},set(o){Object.defineProperty(this,e,{configurable:!0,writable:!0,enumerable:i,value:o})}})}const Em="~constantCatch";function Am(n){const e=()=>n;return e[Em]=!0,e}var _u;const Ia={value:void 0,enumerable:!1};let bu="captureStackTrace"in Error?Error:null;function Cm(n){const e=bu;if(e){const t=e.stackTraceLimit;if(typeof t=="number"){try{e.stackTraceLimit=0}catch{return bu=null,new n}try{return new n}finally{e.stackTraceLimit=t}}}return new n}function ie(n,e,t,i){const s={};function o(h){this.def=h,this.constr=d,this.traits=new Set}o.prototype=s;const r=t,a=r&&new WeakSet;function c(h,f){if(h._zod){if(h._zod.traits.has(n))return}else{Ia.value=new o(f);try{Object.defineProperty(h,"_zod",Ia)}finally{Ia.value=void 0}}if(h._zod.traits.add(n),e(h,f),a){const y=Object.getPrototypeOf(h),g=h._zod.constr.prototype;let m=y;for(;m&&m!==g;)m=Object.getPrototypeOf(m);const _=m??y;a.has(_)||(a.add(_),xm(_,r))}const p=d.prototype;for(const y in p)Object.prototype.hasOwnProperty.call(p,y)&&(y in h||(h[y]=p[y].bind(h)))}const l=i?.Parent??Object;class u extends l{}Object.defineProperty(u,"name",{value:n});function d(h){const f=i?.Parent?Cm(u):this;c(f,h);const p=f._zod.deferred;if(p){for(const g of p)g();f._zod.deferred=void 0}const y=globalThis.__zod_globalConfig?.postProcessor;return y&&y(f),f}return Object.defineProperty(d,"init",{value:c}),Object.defineProperty(d,Symbol.hasInstance,{value:h=>i?.Parent&&h instanceof i.Parent?!0:h?._zod?.traits?.has(n)}),Object.defineProperty(d,"name",{value:n}),d}class Qi extends Error{constructor(){super("Encountered Promise during synchronous parse. Use .parseAsync() instead.")}}class Yd extends Error{constructor(e){super(`Encountered unidirectional transform during encode: ${e}`),this.name="ZodEncodeError"}}(_u=globalThis).__zod_globalConfig??(_u.__zod_globalConfig={});const jn=globalThis.__zod_globalConfig;function Bi(n){return n&&Object.assign(jn,n),jn}function Pm(){const n=this._zod;return n.message??(n.message=JSON.stringify(n.def,Tc,2)),n.message}function Rm(n){this._zod.message=n}const Lm={get:Pm,set:Rm,enumerable:!0,configurable:!0},Da={value:void 0,enumerable:!1},xu=new WeakSet([Object.prototype,Error.prototype]),Im=(n,e)=>{n.name="$ZodError",Da.value=e,Object.defineProperty(n,"issues",Da),Da.value=void 0,Object.defineProperty(n,"message",Lm);const t=Object.getPrototypeOf(n);xu.has(t)||(xu.add(t),Object.defineProperty(t,"toString",{configurable:!0,enumerable:!1,get(){const i=()=>this.message;return Object.defineProperty(this,"toString",{value:i,configurable:!0,writable:!0}),i},set(i){Object.defineProperty(this,"toString",{value:i,configurable:!0,writable:!0})}}))},Dm=ie("$ZodError",Im);function km(n,e,t){return Object.prototype.hasOwnProperty.call(n,e)||(e==="__proto__"?Object.defineProperty(n,e,{value:t(),writable:!0,enumerable:!0,configurable:!0}):n[e]=t()),n[e]}function Nm(n,e=t=>t.message){const t={},i=[];for(const s of n.issues)s.path.length>0?km(t,s.path[0],()=>[]).push(e(s)):i.push(e(s));return{formErrors:i,fieldErrors:t}}function Um(n,e=t=>t.message){const t={_errors:[]},i=(s,o=[])=>{for(const r of s.issues)if(r.code==="invalid_union"&&r.errors.length)r.errors.map(a=>i({issues:a},[...o,...r.path]));else if(r.code==="invalid_key")i({issues:r.issues},[...o,...r.path]);else if(r.code==="invalid_element")i({issues:r.issues},[...o,...r.path]);else{const a=[...o,...r.path];if(a.length===0)t._errors.push(e(r));else{let c=t,l=0;for(;l<a.length;){const u=a[l],d=l===a.length-1;if(u==="_errors"){d&&c._errors.push(e(r)),l++;continue}Object.prototype.hasOwnProperty.call(c,u)||Object.defineProperty(c,u,{value:{_errors:[]},enumerable:!0,writable:!0,configurable:!0});const h=c[u];d&&h._errors.push(e(r)),c=h,l++}}}};return i(n),t}function ba(n,e){return{callee:e?.callee??n,Err:e?.Err}}const Pl=n=>{const e=(t,i,s,o)=>{const r=s?{...s,async:!1}:{async:!1},a=t._zod.run({value:i,issues:[]},r);if(a instanceof Promise)throw new Qi;if(a.issues.length){const c=new(o?.Err??n)(a.issues.map(l=>Ys(l,r,Bi())));throw Gd(c,o?.callee??e),c}return a.value};return e},Rl=n=>{const e=async(t,i,s,o)=>{const r=s?{...s,async:!0}:{async:!0};let a=t._zod.run({value:i,issues:[]},r);if(a instanceof Promise&&(a=await a),a.issues.length){const c=new(o?.Err??n)(a.issues.map(l=>Ys(l,r,Bi())));throw Gd(c,o?.callee??e),c}return a.value};return e},Ll=n=>(e,t,i)=>{const s=i?{...i,async:!1}:{async:!1},o=e._zod.run({value:t,issues:[]},s);if(o instanceof Promise)throw new Qi;return o.issues.length?Jd(n,o.issues,s):{success:!0,data:o.value}};function Jd(n,e,t){let i;return{success:!1,get error(){return i||(i=new n(e.map(s=>Ys(s,t,Bi()))),e=void 0,t=void 0),i},set error(s){i=s,e=void 0,t=void 0}}}const Il=n=>async(e,t,i)=>{const s=i?{...i,async:!0}:{async:!0};let o=e._zod.run({value:t,issues:[]},s);return o instanceof Promise&&(o=await o),o.issues.length?Jd(n,o.issues,s):{success:!0,data:o.value}},Bm=Symbol.for("zod.compile.invalid"),Om=Symbol.for("zod.compile.fallback"),zm=((n,e,t)=>{const i=n._zod.bag.validator;if(i!==void 0){if(i(e)!==Bm)return!0;if(i.definite===!0&&t===void 0)return!1}return Fm(n,e,t)});function Fm(n,e,t){const i=t?{...t,async:!1,abortEarly:!0}:{async:!1,abortEarly:!0},s=n._zod.bag.fallbackRun;let o;if(s?(i[Om]=!0,o=s({value:e,issues:[]},i)):o=n._zod.run({value:e,issues:[]},i),o instanceof Promise)throw new Qi;return o.issues.length===0}const Hm=async(n,e,t)=>{const i=t?{...t,async:!0,abortEarly:!0}:{async:!0,abortEarly:!0};let s=n._zod.run({value:e,issues:[]},i);return s instanceof Promise&&(s=await s),s.issues.length===0},Gm=n=>{const e=Pl(n),t=(i,s,o,r)=>{const a=o?{...o,direction:"backward"}:{direction:"backward"};return e(i,s,a,ba(t,r))};return t},Vm=n=>{const e=Pl(n),t=(i,s,o,r)=>e(i,s,o,ba(t,r));return t},Wm=n=>{const e=Rl(n),t=async(i,s,o,r)=>{const a=o?{...o,direction:"backward"}:{direction:"backward"};return await e(i,s,a,ba(t,r))};return t},$m=n=>{const e=Rl(n),t=async(i,s,o,r)=>await e(i,s,o,ba(t,r));return t},Zm=n=>(e,t,i)=>{const s=i?{...i,direction:"backward"}:{direction:"backward"};return Ll(n)(e,t,s)},Xm=n=>(e,t,i)=>Ll(n)(e,t,i),qm=n=>async(e,t,i)=>{const s=i?{...i,direction:"backward"}:{direction:"backward"};return Il(n)(e,t,s)},jm=n=>async(e,t,i)=>Il(n)(e,t,i),Ym=/^[cC][0-9a-z]{6,}$/,Jm=/^[0-9a-z]+$/,Km=/^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/,Qm=/^[0-9a-vA-V]{20}$/,eg=/^[A-Za-z0-9]{27}$/,tg=/^[a-zA-Z0-9_-]{21}$/;function ng(n){return new RegExp(`^[a-zA-Z0-9_-]{${n}}$`)}const ig=/^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/,sg=/^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/,Su=n=>n?new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${n}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`):/^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/,og=/^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/,rg="^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$";function ag(){return new RegExp(rg,"u")}const cg=/^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/,lg=/^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/,ug=/^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/,hg=/^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/,dg=/^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/,fg=/^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/,pg=/^https?$/,mg=/^\+[1-9]\d{6,14}$/,Kd="(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))";function gg(n){return new RegExp(`^${n}$`)}const vg=gg(Kd);function Ec(n){const e="(?:[01]\\d|2[0-3]):[0-5]\\d";return typeof n.precision=="number"?n.precision===-1?`${e}`:n.precision===0?`${e}:[0-5]\\d`:`${e}:[0-5]\\d\\.\\d{${n.precision}}`:n.seconds?`${e}:[0-5]\\d(?:\\.\\d+)?`:`${e}(?::[0-5]\\d(?:\\.\\d+)?)?`}function yg(n){return new RegExp(`^${Ec(n)}$`)}function _g(n){const e=["Z"];n.offset&&e.push("([+-](?:[01]\\d|2[0-3]):[0-5]\\d)");const t=`${Ec({precision:n.precision,seconds:!0})}(?:${e.join("|")})`,i=n.local?`${t}|${Ec({precision:n.precision})}`:t;return new RegExp(`^${Kd}T(?:${i})$`)}const bg=/^[\s\S]{0,}$/,xg=/^-?\d+(?:\.\d+)?$/,Sg=/^(?:true|false)$/i,Mg=/^[^A-Z]*$/,Tg=/^[^a-z]*$/,yn=ie("$ZodCheck",(n,e)=>{var t;n._zod??(n._zod={}),n._zod.def=e,(t=n._zod).onattach??(t.onattach=[])}),Dl=n=>{const e=n.value;return!im(e)&&e.length!==void 0},ra={number:"number",bigint:"bigint",object:"date"},Qd=ie("$ZodCheckLessThan",(n,e)=>{yn.init(n,e);const t=ra[typeof e.value];n._zod.check=i=>{(e.inclusive?i.value<=e.value:i.value<e.value)||i.issues.push({origin:ra[typeof i.value]??t,code:"too_big",maximum:typeof e.value=="object"?e.value.getTime():e.value,input:i.value,inclusive:e.inclusive,inst:n,continue:!e.abort})}}),ef=ie("$ZodCheckGreaterThan",(n,e)=>{yn.init(n,e);const t=ra[typeof e.value];n._zod.check=i=>{(e.inclusive?i.value>=e.value:i.value>e.value)||i.issues.push({origin:ra[typeof i.value]??t,code:"too_small",minimum:typeof e.value=="object"?e.value.getTime():e.value,input:i.value,inclusive:e.inclusive,inst:n,continue:!e.abort})}}),wg=ie("$ZodCheckMultipleOf",(n,e)=>{yn.init(n,e),n._zod.check=t=>{if(typeof t.value!=typeof e.value)throw new Error("Cannot mix number and bigint in multiple_of check.");(typeof t.value=="bigint"?e.value!==BigInt(0)&&t.value%e.value===BigInt(0):sm(t.value,e.value)===0)||t.issues.push({origin:typeof t.value,code:"not_multiple_of",divisor:e.value,input:t.value,inst:n,continue:!e.abort})}}),Eg=ie("$ZodCheckNumberFormat",(n,e)=>{yn.init(n,e),e.format=e.format||"float64";const t=e.format?.includes("int"),i=t?"int":"number",[s,o]=$d[e.format];n._zod.check=r=>{const a=r.value;if(t){if(!Number.isInteger(a)){r.issues.push({expected:i,format:e.format,code:"invalid_type",continue:!1,input:a,inst:n});return}if(!Number.isSafeInteger(a)){a>0?r.issues.push({input:a,code:"too_big",maximum:Number.MAX_SAFE_INTEGER,note:"Integers must be within the safe integer range.",inst:n,origin:i,inclusive:!0,continue:!e.abort}):r.issues.push({input:a,code:"too_small",minimum:Number.MIN_SAFE_INTEGER,note:"Integers must be within the safe integer range.",inst:n,origin:i,inclusive:!0,continue:!e.abort});return}}a<s&&r.issues.push({origin:"number",input:a,code:"too_small",minimum:s,inclusive:!0,inst:n,continue:!e.abort}),a>o&&r.issues.push({origin:"number",input:a,code:"too_big",maximum:o,inclusive:!0,inst:n,continue:!e.abort})}}),Ag=ie("$ZodCheckMaxLength",(n,e)=>{var t;yn.init(n,e),(t=n._zod.def).when??(t.when=Dl),n._zod.check=i=>{const s=i.value,o=s.length;if((typeof s=="string"&&o>e.maximum?Al(s):o)<=e.maximum)return;const a=Cl(s);i.issues.push({origin:a,code:"too_big",maximum:e.maximum,inclusive:!0,input:s,inst:n,continue:!e.abort})}}),Cg=ie("$ZodCheckMinLength",(n,e)=>{var t;yn.init(n,e),(t=n._zod.def).when??(t.when=Dl),n._zod.check=i=>{const s=i.value,o=s.length;if((typeof s=="string"&&o>=e.minimum&&o<e.minimum*2?Al(s):o)>=e.minimum)return;const a=Cl(s);i.issues.push({origin:a,code:"too_small",minimum:e.minimum,inclusive:!0,input:s,inst:n,continue:!e.abort})}}),Pg=ie("$ZodCheckLengthEquals",(n,e)=>{var t;yn.init(n,e),(t=n._zod.def).when??(t.when=Dl),n._zod.check=i=>{const s=i.value,o=s.length,r=typeof s=="string"&&o>=e.length&&o<=e.length*2?Al(s):o;if(r===e.length)return;const a=Cl(s),c=r>e.length;i.issues.push({origin:a,...c?{code:"too_big",maximum:e.length}:{code:"too_small",minimum:e.length},inclusive:!0,exact:!0,input:i.value,inst:n,continue:!e.abort})}}),xa=ie("$ZodCheckStringFormat",(n,e)=>{var t,i;yn.init(n,e),e.pattern?(t=n._zod).check??(t.check=s=>{e.pattern.lastIndex=0,!e.pattern.test(s.value)&&s.issues.push({origin:"string",code:"invalid_format",format:e.format,input:s.value,...e.pattern?{pattern:e.pattern.toString()}:{},inst:n,continue:!e.abort})}):(i=n._zod).check??(i.check=()=>{})}),Rg=ie("$ZodCheckRegex",(n,e)=>{xa.init(n,e),n._zod.check=t=>{e.pattern.lastIndex=0,!e.pattern.test(t.value)&&t.issues.push({origin:"string",code:"invalid_format",format:"regex",input:t.value,pattern:e.pattern.toString(),inst:n,continue:!e.abort})}}),Lg=ie("$ZodCheckLowerCase",(n,e)=>{e.pattern??(e.pattern=Mg),xa.init(n,e)}),Ig=ie("$ZodCheckUpperCase",(n,e)=>{e.pattern??(e.pattern=Tg),xa.init(n,e)}),Dg=ie("$ZodCheckIncludes",(n,e)=>{yn.init(n,e);const t=Hs(e.includes),i=new RegExp(typeof e.position=="number"?`^.{${e.position},}${t}`:t);e.pattern=i,n._zod.check=s=>{s.value.includes(e.includes,e.position)||s.issues.push({origin:"string",code:"invalid_format",format:"includes",includes:e.includes,input:s.value,inst:n,continue:!e.abort})}}),kg=ie("$ZodCheckStartsWith",(n,e)=>{yn.init(n,e);const t=new RegExp(`^${Hs(e.prefix)}.*`);e.pattern??(e.pattern=t),n._zod.check=i=>{i.value.startsWith(e.prefix)||i.issues.push({origin:"string",code:"invalid_format",format:"starts_with",prefix:e.prefix,input:i.value,inst:n,continue:!e.abort})}}),Ng=ie("$ZodCheckEndsWith",(n,e)=>{yn.init(n,e);const t=new RegExp(`.*${Hs(e.suffix)}$`);e.pattern??(e.pattern=t),n._zod.check=i=>{i.value.endsWith(e.suffix)||i.issues.push({origin:"string",code:"invalid_format",format:"ends_with",suffix:e.suffix,input:i.value,inst:n,continue:!e.abort})}}),Ug=ie("$ZodCheckOverwrite",(n,e)=>{yn.init(n,e),n._zod.check=t=>{t.value=e.tx(t.value)}});class Bg{constructor(e=[],t={}){this.content=[],this.indent=0,this.args=e,this.closed=t}indented(e){this.indent+=1;try{e(this)}finally{this.indent-=1}}write(e){if(typeof e=="function"){e(this,{execution:"sync"}),e(this,{execution:"async"});return}const i=e.split(`
`).filter(r=>r),s=Math.min(...i.map(r=>r.length-r.trimStart().length)),o=i.map(r=>r.slice(s)).map(r=>" ".repeat(this.indent*2)+r);for(const r of o)this.content.push(r)}compile(){const e=Function,t=this?.content??[""];return new e(...Object.keys(this.closed),`return function (${this.args.join(", ")}) {
${t.join(`
`)}
};`)(...Object.values(this.closed))}}const Og={major:4,minor:6,patch:7},zt=ie("$ZodType",(n,e)=>{var t;n??(n={}),n._zod.def=e,n._zod.bag=n._zod.bag||{},n._zod.version=Og;const i=n._zod.def.checks,s=n._zod.traits.has("$ZodCheck")?[n,...i??[]]:i?.length?[...i]:[];for(const o of s)for(const r of o._zod.onattach)r(n);if(s.length===0)(t=n._zod).deferred??(t.deferred=[]),n._zod.deferred?.push(()=>{n._zod.run=n._zod.parse});else{const o=(a,c,l)=>{if(a.memo)return a;let u=ri(a),d;for(const h of c){if(h._zod.def.when){if(ym(a)||!h._zod.def.when(a))continue}else if(u)continue;const f=a.issues.length,p=h._zod.check(a);if(p instanceof Promise&&l?.async===!1)throw new Qi;if(d||p instanceof Promise)d=(d??Promise.resolve()).then(async()=>{await p,a.issues.length!==f&&(wc(a.issues,f,n),u||(u=ri(a,f)))});else{if(a.issues.length===f)continue;wc(a.issues,f,n),u||(u=ri(a,f))}}return d?d.then(()=>a):a},r=(a,c,l)=>{if(ri(a))return a.aborted=!0,a;const u=o(c,s,l);if(u instanceof Promise){if(l.async===!1)throw new Qi;return u.then(d=>n._zod.parse(d,l))}return n._zod.parse(u,l)};n._zod.run=(a,c)=>{if(c.skipChecks)return n._zod.parse(a,c);if(c.direction==="backward"){const u=n._zod.parse({value:a.value,issues:[]},{...c,skipChecks:!0});return u instanceof Promise?u.then(d=>r(d,a,c)):r(u,a,c)}const l=n._zod.parse(a,c);if(l instanceof Promise){if(c.async===!1)throw new Qi;return l.then(u=>o(u,s,c))}return o(l,s,c)}}},{get"~standard"(){return qd(this,"~standard",nf(this))},set"~standard"(n){Ii(this,"~standard",n)}}),tf=(n,e)=>n.issues.length?{issues:n.issues.map(t=>Ys(t,e,Bi()))}:{value:n.value};async function zg(n,e){const t={async:!0};return tf(await n._zod.run({value:e,issues:[]},t),t)}function nf(n){return{validate:e=>{const t={async:!1};try{const i=n._zod.run({value:e,issues:[]},t);if(!(i instanceof Promise))return tf(i,t)}catch{}return zg(n,e)},vendor:"zod",version:1}}const kl=ie("$ZodString",(n,e)=>{zt.init(n,e),n._zod.pattern=e.pattern??bg,n._zod.parse=(t,i)=>{if(e.coerce)try{t.value=String(t.value)}catch{}return typeof t.value=="string"||t.issues.push({expected:"string",code:"invalid_type",input:t.value,inst:n}),t}}),Lt=ie("$ZodStringFormat",(n,e)=>{xa.init(n,e),kl.init(n,e)}),Fg=ie("$ZodGUID",(n,e)=>{e.pattern??(e.pattern=sg),Lt.init(n,e)}),Hg=ie("$ZodUUID",(n,e)=>{if(e.version){const i={v1:1,v2:2,v3:3,v4:4,v5:5,v6:6,v7:7,v8:8}[e.version];if(i===void 0)throw new Error(`Invalid UUID version: "${e.version}"`);e.pattern??(e.pattern=Su(i))}else e.pattern??(e.pattern=Su());Lt.init(n,e)}),Gg=ie("$ZodEmail",(n,e)=>{e.pattern??(e.pattern=og),Lt.init(n,e)}),sf=1,aa=2;function of(n){try{return typeof URL<"u"&&typeof URL.canParse=="function"?URL.canParse(n):(new URL(n),!0)}catch{return!1}}function Vg(n,e){return!("normalize"in e)&&!("hostname"in e)&&!("protocol"in e)?of(n)||aa:Wg(n,e)}function Wg(n,e){if(!e.normalize&&e.protocol?.source===pg.source&&!/^https?:\/\//i.test(n))return sf;try{if(typeof URL<"u"){const t=URL;if(typeof t.parse=="function")return t.parse(n)??aa}return new URL(n)}catch{return aa}}const $g=/[\t\n\r]/g;function Mu(n){return n.replace($g,"")}function Zg(n,e){return e.lastIndex=0,e.test(n.hostname)}function Xg(n,e){return e.lastIndex=0,e.test(n.protocol.endsWith(":")?n.protocol.slice(0,-1):n.protocol)}const qg=ie("$ZodURL",(n,e)=>{Lt.init(n,e),n._zod.check=t=>{try{const i=t.value.trim(),s=Vg(i,e);if(s===sf){t.issues.push({code:"invalid_format",format:"url",note:"Invalid URL format",input:t.value,inst:n,continue:!e.abort});return}if(s===aa){t.issues.push({code:"invalid_format",format:"url",input:t.value,inst:n,continue:!e.abort});return}if(s===!0){t.value=Mu(i);return}e.hostname&&!Zg(s,e.hostname)&&t.issues.push({code:"invalid_format",format:"url",note:"Invalid hostname",pattern:e.hostname.source,input:t.value,inst:n,continue:!e.abort}),e.protocol&&!Xg(s,e.protocol)&&t.issues.push({code:"invalid_format",format:"url",note:"Invalid protocol",pattern:e.protocol.source,input:t.value,inst:n,continue:!e.abort}),t.value=e.normalize?s.href:Mu(i);return}catch{t.issues.push({code:"invalid_format",format:"url",input:t.value,inst:n,continue:!e.abort})}}}),jg=ie("$ZodEmoji",(n,e)=>{e.pattern??(e.pattern=ag()),Lt.init(n,e)}),Yg=ie("$ZodNanoID",(n,e)=>{if(e.length!==void 0&&(!Number.isInteger(e.length)||e.length<1))throw new Error(`Invalid nanoid length: ${e.length}`);e.pattern??(e.pattern=e.length===void 0?tg:ng(e.length)),Lt.init(n,e)}),Jg=ie("$ZodCUID",(n,e)=>{e.pattern??(e.pattern=Ym),Lt.init(n,e)}),Kg=ie("$ZodCUID2",(n,e)=>{e.pattern??(e.pattern=Jm),Lt.init(n,e)}),Qg=ie("$ZodULID",(n,e)=>{e.pattern??(e.pattern=Km),Lt.init(n,e)}),e0=ie("$ZodXID",(n,e)=>{e.pattern??(e.pattern=Qm),Lt.init(n,e)}),t0=ie("$ZodKSUID",(n,e)=>{e.pattern??(e.pattern=eg),Lt.init(n,e)}),n0=ie("$ZodISODateTime",(n,e)=>{e.pattern??(e.pattern=_g(e)),Lt.init(n,e)}),i0=ie("$ZodISODate",(n,e)=>{e.pattern??(e.pattern=vg),Lt.init(n,e)}),s0=ie("$ZodISOTime",(n,e)=>{e.pattern??(e.pattern=yg(e)),Lt.init(n,e)}),o0=ie("$ZodISODuration",(n,e)=>{e.pattern??(e.pattern=ig),Lt.init(n,e)}),r0=ie("$ZodIPv4",(n,e)=>{e.pattern??(e.pattern=cg),Lt.init(n,e)}),a0=/^[0-9a-fA-F:.]+$/;function rf(n){return a0.test(n)?of(`http://[${n}]`):!1}const c0=ie("$ZodIPv6",(n,e)=>{e.pattern??(e.pattern=lg),Lt.init(n,e),n._zod.check=t=>{rf(t.value)||t.issues.push({code:"invalid_format",format:"ipv6",input:t.value,inst:n,continue:!e.abort})}}),l0=ie("$ZodCIDRv4",(n,e)=>{e.pattern??(e.pattern=ug),Lt.init(n,e)});function u0(n){const e=n.split("/");if(e.length!==2)return!1;const[t,i]=e;if(!i)return!1;const s=Number(i);return`${s}`!==i||s<0||s>128?!1:rf(t)}const h0=ie("$ZodCIDRv6",(n,e)=>{e.pattern??(e.pattern=hg),Lt.init(n,e),n._zod.check=t=>{u0(t.value)||t.issues.push({code:"invalid_format",format:"cidrv6",input:t.value,inst:n,continue:!e.abort})}});function af(n){if(n==="")return!0;if(/\s/.test(n)||n.length%4!==0)return!1;try{return atob(n),!0}catch{return!1}}const cf=/^[0-9a-zA-Z+/]*={0,2}$/,d0=ie("$ZodBase64",(n,e)=>{e.pattern??(e.pattern=cf),Lt.init(n,e),n._zod.check=t=>{af(t.value)||t.issues.push({code:"invalid_format",format:"base64",input:t.value,inst:n,continue:!e.abort})}}),Nl=/^[A-Za-z0-9_-]*$/;function f0(n){if(!Nl.test(n))return!1;const e=n.replace(/[-_]/g,i=>i==="-"?"+":"/"),t=e.padEnd(Math.ceil(e.length/4)*4,"=");return af(t)}const p0=ie("$ZodBase64URL",(n,e)=>{e.pattern??(e.pattern=Nl),Lt.init(n,e),n._zod.check=t=>{f0(t.value)||t.issues.push({code:"invalid_format",format:"base64url",input:t.value,inst:n,continue:!e.abort})}}),m0=ie("$ZodE164",(n,e)=>{e.pattern??(e.pattern=mg),Lt.init(n,e)});function g0(n,e=null){try{const t=n.split(".");if(t.length!==3)return!1;const[i]=t;if(!i)return!1;const s=JSON.parse(atob(i));return!("typ"in s&&s?.typ!=="JWT"||!s.alg||e&&(!("alg"in s)||s.alg!==e))}catch{return!1}}const v0=ie("$ZodJWT",(n,e)=>{Lt.init(n,e),n._zod.check=t=>{g0(t.value,e.alg)||t.issues.push({code:"invalid_format",format:"jwt",input:t.value,inst:n,continue:!e.abort})}}),lf=ie("$ZodNumber",(n,e)=>{zt.init(n,e),n._zod.pattern=xg,n._zod.parse=(t,i)=>{if(e.coerce)try{t.value=Number(t.value)}catch{}const s=t.value;if(typeof s=="number"&&!Number.isNaN(s)&&Number.isFinite(s))return t;const o=typeof s=="number"?Number.isNaN(s)?"NaN":Number.isFinite(s)?void 0:String(s):void 0;return t.issues.push({expected:"number",code:"invalid_type",input:s,inst:n,...o?{received:o}:{}}),t}}),y0=ie("$ZodNumberFormat",(n,e)=>{Eg.init(n,e),lf.init(n,e)}),_0=ie("$ZodBoolean",(n,e)=>{zt.init(n,e),n._zod.pattern=Sg,n._zod.parse=(t,i)=>{if(e.coerce)try{t.value=!!t.value}catch{}const s=t.value;return typeof s=="boolean"||t.issues.push({expected:"boolean",code:"invalid_type",input:s,inst:n}),t}}),b0=ie("$ZodUnknown",(n,e)=>{zt.init(n,e),n._zod.parse=t=>t}),x0=ie("$ZodNever",(n,e)=>{zt.init(n,e),n._zod.parse=(t,i)=>(t.issues.push({expected:"never",code:"invalid_type",input:t.value,inst:n}),t)});function S0(n,e){const t=yu(n._zod.def.checks);if(!t.length)return;const i=Math.min(...t.map(o=>o[0])),s=n._zod.parse;n._zod.parse=(o,r)=>{const a=e(o.value);if(a>i&&!r?.skipChecks&&r?.direction!=="backward"){for(const[c,l]of yu(n._zod.def.checks))if(a>c&&l._zod.def.when(o)){const u=o.issues.length;return l._zod.check(o),o.issues[u].continue=!1,wc(o.issues,u,n),o}}return s(o,r)}}const M0=n=>Array.isArray(n)?n.length:-1;function Tu(n,e,t){n.issues.length&&e.issues.push(...Xd(t,n.issues)),e.value[t]=n.value}const T0=ie("$ZodArray",(n,e)=>{zt.init(n,e);const t=jn.memoizer;t?.attach(n),n._zod.parse=(i,s)=>{const o=i.value;if(!Array.isArray(o))return i.issues.push({expected:"array",code:"invalid_type",input:o,inst:n}),i;i.value=t?t.alloc(n,i,Array(o.length),s):Array(o.length);const r=[],a=s?.abortEarly;for(let c=0;c<o.length;c++){const l=o[c],u=e.element._zod.run({value:l,issues:[]},s);if(u instanceof Promise)r.push(u.then(d=>Tu(d,i,c)));else if(Tu(u,i,c),a&&u.issues.length!==0&&ri(u))break}return r.length?Promise.all(r).then(()=>i):i},S0(n,M0)});function ca(n,e,t,i,s,o){const r=t in i,a=o==="optional";if(!(!r&&a&&s==="optional")){if(n.issues.length){if(s!==void 0&&a&&!r)return;e.issues.push(...Xd(t,n.issues))}if(!r&&s===void 0){n.issues.length||e.issues.push({code:"invalid_type",expected:"nonoptional",input:void 0,path:[t]});return}n.value===void 0?(r||s==="defaulted"&&!a)&&(e.value[t]=void 0):e.value[t]=n.value}}const w0=[];function uf(n){const e=Object.keys(n.shape),t=Object.getOwnPropertySymbols(n.shape),i=t.length?t:w0,s=i.length?[...e,...i]:e;for(const r of s)if(!n.shape?.[r]?._zod?.traits?.has("$ZodType"))throw new Error(`Invalid element at key "${String(r)}": expected a Zod schema`);const o=um(n.shape);return{...n,allKeys:s,symbolKeys:i,keySet:new Set(e),numKeys:e.length,optionalKeys:new Set(o)}}function hf(n,e,t,i,s,o,r){const a=[],c=s.keySet,l=s.catchall._zod,u=l.def.type,d=l.optin,h=l.optout;let f=0;for(const p in e){if(r&&t.issues.length!==f){if(ri(t,f))break;f=t.issues.length}if(c.has(p))continue;if(p==="__proto__"){u==="never"&&a.push(p);continue}if(u==="never"){a.push(p);continue}const y=l.run({value:e[p],issues:[]},i);y instanceof Promise?n.push(y.then(g=>ca(g,t,p,e,d,h))):ca(y,t,p,e,d,h)}return a.length&&t.issues.push({code:"unrecognized_keys",keys:a,input:e,inst:o,continue:!0}),n.length?Promise.all(n).then(()=>t):t}const E0=ie("$ZodObject",(n,e)=>{zt.init(n,e);const t=Object.getOwnPropertyDescriptor(e,"shape"),i=t?.get?t.get.raw:e.shape??{};if(i){const l=()=>{const u={...i};return Object.defineProperty(e,"shape",{value:u}),l.raw=u,u};l.raw=i,Object.defineProperty(e,"shape",{get:l})}const s=ya(()=>uf(e));vt(n,"propValues",l=>{const u=l.def.shape,d={};for(const h in u){const f=u[h]._zod;if(f.values){Object.prototype.hasOwnProperty.call(d,h)||Ni(d,h,new Set);for(const p of f.values)d[h].add(p);f.optin!==void 0&&d[h].add(void 0)}}return d});const o=Io,r=e.catchall;let a;const c=jn.memoizer;c?.attach(n),n._zod.parse=(l,u)=>{a??(a=s.value);const d=l.value;if(!o(d))return l.issues.push({expected:"object",code:"invalid_type",input:d,inst:n}),l;l.value=c?c.alloc(n,l,{},u):{};const h=[],f=a.shape,p=u?.abortEarly;let y=l.issues.length;for(const g of a.allKeys){if(p&&l.issues.length!==y){if(ri(l,y))break;y=l.issues.length}if(g==="__proto__")continue;const m=f[g],_=m._zod.optin,b=m._zod.optout,v=m._zod.run({value:d[g],issues:[]},u);v instanceof Promise?h.push(v.then(w=>ca(w,l,g,d,_,b))):ca(v,l,g,d,_,b)}return r?hf(h,d,l,u,s.value,n,p===!0):h.length?Promise.all(h).then(()=>l):l}}),A0=ie("$ZodObjectJIT",(n,e)=>{E0.init(n,e);const t=n._zod.parse,i=ya(()=>uf(e)),s=jn.memoizer,o=f=>{const p=i.value,y=p.symbolKeys,g=new Bg(["payload","ctx"],{shape:f,inst:n,memo:s,syms:y}),m=w=>`shape[${w}]._zod.run({ value: input[${w}], issues: [] }, ctx)`,_=(w,x)=>`
          let ${w}_ab = false;
          for (let i = 0; i < ${w}.issues.length; i++) {
            const iss = ${w}.issues[i];
            iss.path = iss.path ? [${x}, ...iss.path] : [${x}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${w}_ab = true;
          }
          if (${w}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;g.write("const input = payload.value;");const b=Object.create(null);let v=0;for(const w of p.allKeys)b[w]=`key_${v++}`;g.write(s?"const newResult = memo.alloc(inst, payload, {}, ctx);":"const newResult = {};");for(const w of p.allKeys){if(w==="__proto__")continue;const x=b[w],E=typeof w=="symbol"?`syms[${y.indexOf(w)}]`:rm(w),A=`${E} in input`,S=f[w],M=S?._zod?.optin,R=M!==void 0,N=S?._zod?.optout==="optional";if(g.write(`const ${x} = ${m(E)};`),R&&N){const k=M==="optional"?`${x}_present`:`${x}.value !== undefined || ${x}_present`;g.write(`
        const ${x}_present = ${A};
        if (!${x}.issues.length || ${x}_present) {
          if (${x}.issues.length) {${_(x,E)}
          }

          if (${k}) {
            newResult[${E}] = ${x}.value;
          }
        }

      `)}else R?(g.write(`
        if (${x}.issues.length) {${_(x,E)}
        }
      `),M==="defaulted"?g.write(`newResult[${E}] = ${x}.value;`):g.write(`
        if (${x}.value !== undefined || ${A}) {
          newResult[${E}] = ${x}.value;
        }
      `)):g.write(`
        const ${x}_present = ${A};
        if (${x}.issues.length) {${_(x,E)}
        }
        if (!${x}_present && !${x}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${E}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${x}_present) {
          newResult[${E}] = ${x}.value;
        }

      `)}return g.write("payload.value = newResult;"),g.write("return payload;"),g.compile()};let r;const a=Io,c=!jn.jitless,u=c&&cm.value,d=e.catchall;let h;n._zod.parse=(f,p)=>{h??(h=i.value);const y=f.value;return a(y)?c&&u&&p?.async===!1&&p.jitless!==!0?(r||(r=o(e.shape)),f=r(f,p),d?hf([],y,f,p,h,n,p?.abortEarly===!0):f):t(f,p):(f.issues.push({expected:"object",code:"invalid_type",input:y,inst:n}),f)}});function wu(n,e,t,i){for(const o of n)if(o.issues.length===0)return e.value=o.value,e;const s=n.filter(o=>!ri(o));return s.length===1?(e.value=s[0].value,s[0]):(e.issues.push({code:"invalid_union",input:e.value,inst:t,errors:n.map(o=>o.issues.map(r=>Ys(r,i,Bi())))}),e)}const df=ie("$ZodUnion",(n,e)=>{zt.init(n,e),vt(n,"optin",i=>i.def.options.some(s=>s._zod.optin==="defaulted")?"defaulted":i.def.options.some(s=>s._zod.optin!==void 0)?"optional":void 0),vt(n,"optout",i=>i.def.options.some(s=>s._zod.optout==="optional")?"optional":void 0),vt(n,"values",i=>{if(i.def.options.every(s=>s._zod.values))return new Set(i.def.options.flatMap(s=>Array.from(s._zod.values)))}),vt(n,"pattern",i=>{if(i.def.options.every(s=>s._zod.pattern)){const s=i.def.options.map(o=>o._zod.pattern);return new RegExp(`^(${s.map(o=>wl(o.source)).join("|")})$`)}});const t=e.options.length===1?e.options[0]._zod.run:null;n._zod.parse=(i,s)=>{if(t)return t(i,s);let o=!1;const r=[];for(const a of e.options){const c=a._zod.run({value:i.value,issues:[]},s);if(c instanceof Promise)r.push(c),o=!0;else{if(c.issues.length===0)return c;r.push(c)}}return o?Promise.all(r).then(a=>wu(a,i,n,s)):wu(r,i,n,s)}});function C0(n){const e=new Map;for(const t of n.options){const i=t._zod.propValues?.[n.discriminator];if(!i||i.size===0)throw new Error(`Invalid discriminated union option at index "${n.options.indexOf(t)}"`);for(const s of i)if(e.has(s)){if(s!==void 0)throw new Error(`Duplicate discriminator value "${String(s)}"`);e.set(s,null)}else e.set(s,t)}return e}const P0=ie("$ZodDiscriminatedUnion",(n,e)=>{e.inclusive=!1,df.init(n,e);const t=n._zod.parse;vt(n,"propValues",s=>{const o={};let r=0;for(const a of s.def.options){const c=a._zod.propValues;if(!c||Object.keys(c).length===0)throw new Error(`Invalid discriminated union option at index "${s.def.options.indexOf(a)}"`);c[s.def.discriminator]?.has(void 0)&&r++;for(const[l,u]of Object.entries(c)){Object.prototype.hasOwnProperty.call(o,l)||Ni(o,l,new Set);for(const d of u)o[l].add(d)}}return!s.def.unionFallback&&r>1&&o[s.def.discriminator]?.delete(void 0),o}),e.options.forEach((s,o)=>{const r=El(s._zod.def);if(r&&!Object.prototype.hasOwnProperty.call(r,e.discriminator))throw new Error(`Invalid discriminated union option at index "${o}"`)});const i=ya(()=>C0(e));n._zod.parse=(s,o)=>{const r=s.value;if(!Io(r))return s.issues.push({code:"invalid_type",expected:"object",input:r,inst:n}),s;const a=r?.[e.discriminator],c=i.value.get(a);return c&&(a!==void 0||o.direction!=="backward")?c._zod.run(s,o):e.unionFallback||o.direction==="backward"?t(s,o):(s.issues.push({code:"invalid_union",errors:[],note:"No matching discriminator",discriminator:e.discriminator,options:Array.from(i.value.keys()).filter(l=>i.value.get(l)!==null),input:r,path:[e.discriminator],inst:n}),s)}}),R0=ie("$ZodIntersection",(n,e)=>{zt.init(n,e),n._zod.parse=(t,i)=>{const s=t.value,o=e.left._zod.run({value:s,issues:[]},i),r=e.right._zod.run({value:s,issues:[]},i);return o instanceof Promise||r instanceof Promise?Promise.all([o,r]).then(([c,l])=>Eu(t,c,l)):Eu(t,o,r)}});function Ac(n,e){if(n===e)return{valid:!0,data:n};if(n instanceof Date&&e instanceof Date&&+n==+e)return{valid:!0,data:n};if(Do(n)&&Do(e)){const t=Object.keys(e),i=Object.keys(n).filter(o=>t.indexOf(o)!==-1),s={...n,...e};Object.prototype.hasOwnProperty.call(s,"__proto__")&&delete s.__proto__;for(const o of i){if(o==="__proto__")continue;const r=Ac(n[o],e[o]);if(!r.valid)return{valid:!1,mergeErrorPath:[o,...r.mergeErrorPath]};s[o]=r.data}return{valid:!0,data:s}}if(Array.isArray(n)&&Array.isArray(e)){if(n.length!==e.length)return{valid:!1,mergeErrorPath:[]};const t=[];for(let i=0;i<n.length;i++){const s=n[i],o=e[i],r=Ac(s,o);if(!r.valid)return{valid:!1,mergeErrorPath:[i,...r.mergeErrorPath]};t.push(r.data)}return{valid:!0,data:t}}return{valid:!1,mergeErrorPath:[]}}function Eu(n,e,t){const i=new Map;let s;const o=new Map,r=(l,u)=>{let d;if(l.code==="unrecognized_keys"&&!l.path?.length)s??(s=l),d=l.keys;else if(l.code==="invalid_key"&&l.origin==="record"&&l.path?.length===1){const h=String(l.path[0]);o.has(h)||o.set(h,l),d=[h]}else return!1;for(const h of d)i.has(h)||i.set(h,{}),i.get(h)[u]=!0;return!0};for(const l of e.issues)r(l,"l")||n.issues.push(l);for(const l of t.issues)r(l,"r")||n.issues.push(l);const a=[...i].filter(([,l])=>l.l&&l.r).map(([l])=>l);if(a.length){const l=s?a.filter(u=>s.keys.includes(u)):[];l.length&&n.issues.push({...s,keys:l});for(const u of a)!l.includes(u)&&o.has(u)&&n.issues.push(o.get(u))}const c=Ac(e.value,t.value);if(!c.valid){if(ri(n))return n;throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(c.mergeErrorPath)}`)}return n.value=c.data,n}const L0=ie("$ZodEnum",(n,e)=>{zt.init(n,e);const t=Mc(e.entries),i=new Set(t);n._zod.values=i,vt(n,"pattern",s=>{const o=Mc(s.def.entries).filter(r=>lm.has(typeof r));return new RegExp(o.length?`^(${o.map(r=>Hs(r.toString())).join("|")})$`:"^[^\\s\\S]$")}),n._zod.parse=(s,o)=>{const r=s.value;return i.has(r)||s.issues.push({code:"invalid_value",values:t,input:r,inst:n}),s}}),I0=ie("$ZodLiteral",(n,e)=>{zt.init(n,e);const t=new Set(e.values);n._zod.values=t,vt(n,"pattern",i=>{const s=i.def.values;return new RegExp(s.length?`^(${s.map(o=>typeof o=="string"?Hs(o):o?Hs(o.toString()):String(o)).join("|")})$`:"^[^\\s\\S]$")}),n._zod.parse=(i,s)=>{const o=i.value;return t.has(o)||i.issues.push({code:"invalid_value",values:e.values,input:o,inst:n}),i}}),D0=ie("$ZodTransform",(n,e)=>{zt.init(n,e),n._zod.optin="optional",jn.memoizer?.guard(n),n._zod.parse=(t,i)=>{if(i.direction==="backward")throw new Yd(n.constructor.name);const s=e.transform(t.value,t);if(i.async)return(s instanceof Promise?s:Promise.resolve(s)).then(r=>(t.value=r,t));if(s instanceof Promise)throw new Qi;return t.value=s,t}});function Au(n,e){return n.value=e.issues.length?void 0:e.value,n}const ff=ie("$ZodOptional",(n,e)=>{zt.init(n,e),vt(n,"optin",t=>t.def.innerType._zod.optin==="defaulted"?"defaulted":"optional"),n._zod.optout="optional",vt(n,"values",t=>{const i=t.def.innerType._zod.values;return i?new Set([...i,void 0]):void 0}),vt(n,"pattern",t=>{const i=t.def.innerType._zod.pattern;return i?new RegExp(`^(${wl(i.source)})?$`):void 0}),n._zod.parse=(t,i)=>{if(t.value===void 0){if(e.innerType._zod.optin!=="defaulted")return t;const s=e.innerType._zod.run({value:t.value,issues:[]},i);return s instanceof Promise?s.then(o=>Au(t,o)):Au(t,s)}return e.innerType._zod.run(t,i)}}),k0=ie("$ZodExactOptional",(n,e)=>{ff.init(n,e),vt(n,"values",t=>t.def.innerType._zod.values),vt(n,"pattern",t=>t.def.innerType._zod.pattern),n._zod.parse=(t,i)=>e.innerType._zod.run(t,i)}),N0=ie("$ZodNullable",(n,e)=>{zt.init(n,e),vt(n,"optin",t=>t.def.innerType._zod.optin),vt(n,"optout",t=>t.def.innerType._zod.optout),vt(n,"pattern",t=>{const i=t.def.innerType._zod.pattern;return i?new RegExp(`^(${wl(i.source)}|null)$`):void 0}),vt(n,"values",t=>t.def.innerType._zod.values?new Set([...t.def.innerType._zod.values,null]):void 0),n._zod.parse=(t,i)=>t.value===null?t:e.innerType._zod.run(t,i)}),U0=ie("$ZodDefault",(n,e)=>{zt.init(n,e),n._zod.optin="defaulted",vt(n,"values",t=>t.def.innerType._zod.values),n._zod.parse=(t,i)=>{if(i.direction==="backward")return e.innerType._zod.run(t,i);if(t.value===void 0)return t.value=e.defaultValue,t;const s=e.innerType._zod.run(t,i);return s instanceof Promise?s.then(o=>Cu(o,e)):Cu(s,e)}});function Cu(n,e){return n.value===void 0&&(n.value=e.defaultValue),n}const B0=ie("$ZodPrefault",(n,e)=>{zt.init(n,e),n._zod.optin="defaulted",vt(n,"values",t=>t.def.innerType._zod.values),n._zod.parse=(t,i)=>(i.direction==="backward"||t.value===void 0&&(t.value=e.defaultValue),e.innerType._zod.run(t,i))}),O0=ie("$ZodNonOptional",(n,e)=>{zt.init(n,e),vt(n,"values",t=>{const i=t.def.innerType._zod.values;return i?new Set([...i].filter(s=>s!==void 0)):void 0}),n._zod.parse=(t,i)=>{const s=e.innerType._zod.run(t,i);return s instanceof Promise?s.then(o=>Pu(o,n)):Pu(s,n)}});function Pu(n,e){return!n.issues.length&&n.value===void 0&&n.issues.push({code:"invalid_type",expected:"nonoptional",input:n.value,inst:e}),n}function Ru(n,e,t,i){return e.issues.length?(n.value=t.catchValue({...e,value:n.value,error:{issues:e.issues.map(s=>Ys(s,i,Bi()))},input:n.value}),n):(n.value=e.value,e.memo&&(n.memo=!0),n)}const z0=ie("$ZodCatch",(n,e)=>{zt.init(n,e),vt(n,"optin",t=>t.def.innerType._zod.optin==="defaulted"?"defaulted":"optional"),vt(n,"optout",t=>t.def.innerType._zod.optout),vt(n,"values",t=>t.def.innerType._zod.values),n._zod.parse=(t,i)=>{if(i.direction==="backward")return e.innerType._zod.run(t,i);const s=e.innerType._zod.run({value:t.value,issues:[]},i);return s instanceof Promise?s.then(o=>Ru(t,o,e,i)):Ru(t,s,e,i)}}),F0=ie("$ZodPipe",(n,e)=>{zt.init(n,e),vt(n,"values",t=>t.def.in._zod.values),vt(n,"optin",t=>t.def.in._zod.optin),vt(n,"optout",t=>t.def.out._zod.optout),vt(n,"propValues",t=>t.def.in._zod.propValues),n._zod.parse=(t,i)=>{if(i.direction==="backward"){const o=e.out._zod.run(t,i);return o instanceof Promise?o.then(r=>or(r,e.in,i)):or(o,e.in,i)}const s=e.in._zod.run(t,i);return s instanceof Promise?s.then(o=>or(o,e.out,i)):or(s,e.out,i)}});function or(n,e,t){return n.issues.some(i=>i.code!=="unrecognized_keys")?(n.aborted=!0,n):e._zod.run({value:n.value,issues:n.issues},t)}const H0=ie("$ZodReadonly",(n,e)=>{zt.init(n,e),vt(n,"propValues",t=>t.def.innerType._zod.propValues),vt(n,"values",t=>t.def.innerType._zod.values),vt(n,"optin",t=>t.def.innerType?._zod?.optin),vt(n,"optout",t=>t.def.innerType?._zod?.optout),n._zod.parse=(t,i)=>{if(i.direction==="backward")return e.innerType._zod.run(t,i);const s=e.innerType._zod.run(t,i);return s instanceof Promise?s.then(Lu):Lu(s)}});function Lu(n){return n.memo||(n.value=Object.freeze(n.value)),n}const G0=ie("$ZodCustom",(n,e)=>{yn.init(n,e),zt.init(n,e),n._zod.parse=(t,i)=>t,n._zod.check=t=>{const i=t.value,s=e.fn(i);if(s instanceof Promise)return s.then(o=>Iu(o,t,i,n));Iu(s,t,i,n)}});function Iu(n,e,t,i){if(!n){const s={code:"custom",input:t,inst:i,path:[...i._zod.def.path??[]],continue:!i._zod.def.abort};i._zod.def.params&&(s.params=i._zod.def.params),e.issues.push(ko(s))}}class V0 extends Error{constructor(){super("Cannot parse a reference cycle that closes through a transform"),this.name="ZodCyclicError"}}const Cc="~memo",Du=[];function pf(n){return n!==null&&typeof n=="object"}function ka(n){return n.map(e=>e.path?{...e,path:e.path.slice()}:{...e})}const mf=new WeakMap,bo=0,$r=1,Eo=2;function Zr(n,e,t){const i=mf.get(n);if(i!==void 0)return i?Eo:bo;if(e.has(n))return Eo;e.add(n);let s=bo;const o=u=>{if(s!==Eo&&u?._zod){const d=Zr(u,e);d>s&&(s=d)}},r=(u,d)=>{let h=bo;for(const f of Reflect.ownKeys(u)){const p=Object.getOwnPropertyDescriptor(u,f);if(!p.enumerable)continue;const y=p.get?$r:p.value?._zod?Zr(p.value,e):bo;y>h&&(h=y)}return h},a=u=>{u>s&&(s=u)},c=n._zod.def;switch(c.type){case"object":{const u=El(c);a(u?r(u):$r),o(c.catchall);break}case"array":o(c.element);break;case"tuple":for(const u of c.items)o(u);o(c.rest);break;case"record":case"map":o(c.keyType),o(c.valueType);break;case"set":o(c.valueType);break;case"union":for(const u of c.options)o(u);break;case"intersection":o(c.left),o(c.right);break;case"optional":case"nullable":case"default":case"prefault":case"catch":case"readonly":case"nonoptional":case"promise":case"success":o(c.innerType);break;case"pipe":o(c.in),o(c.out);break;case"function":o(c.input),o(c.output);break;case"lazy":{const u=c._cachedInner??void 0;a(u?Zr(u,e):$r);break}case"template_literal":case"string":case"number":case"int":case"boolean":case"bigint":case"symbol":case"undefined":case"null":case"void":case"never":case"any":case"unknown":case"date":case"nan":case"enum":case"literal":case"file":case"transform":case"custom":break;default:for(const u in c){const d=Object.getOwnPropertyDescriptor(c,u);if(!d||d.get)continue;const h=d.value;if(!(!h||typeof h!="object")){if(h._zod)o(h);else if(Array.isArray(h))for(const f of h)o(f)}}}return e.delete(n),W0(n,s)}function W0(n,e){return e!==$r&&mf.set(n,e===Eo),e}function $0(n,e){let t=n.buckets.get(e);return t||(t=new WeakMap,n.buckets.set(e,t)),t}let rr;const ar=[],Z0={alloc(n,e,t){const i=rr;if(!i)return t;rr=void 0;const s={value:t,issues:null};return i.set(e.value,s),ar.push(s),t},guard(n){var e;(e=n._zod).deferred??(e.deferred=[]),n._zod.deferred.push(()=>{const t=n._zod.parse,i=(s,o)=>{if(o.direction!=="backward"&&q0(o,s.value))throw new V0;return t(s,o)};n._zod.parse=i,n._zod.run===t&&(n._zod.run=i)})},attach(n){var e;let t,i=!1,s,o;(e=n._zod).deferred??(e.deferred=[]),n._zod.deferred.push(()=>{const r=n._zod.parse,a=(c,l)=>{if(t===void 0){const m=Zr(n,new Set);if(m===bo)return n._zod.parse=r,n._zod.run===a&&(n._zod.run=r),r(c,l);m===Eo||i?t=!0:i=!0}const u=c.value;if(!pf(u))return r(c,l);let d=l[Cc];d||(d={buckets:new WeakMap,backEdges:void 0},l[Cc]=d);let h;s===l?h=o:(h=$0(d,n),s=l,o=h);const f=h.get(u);if(f)return c.value=f.value,f.issues?f.issues.length&&c.issues.push(...ka(f.issues)):(c.memo=!0,d.backEdges??(d.backEdges=new WeakSet),d.backEdges.add(f.value)),c;rr=h;const p=ar.length,y=r(c,l);rr=void 0;const g=ar.length>p?ar.pop():void 0;return y instanceof Promise?y.then(m=>(g&&(g.issues=m.issues.length?ka(m.issues):Du),m)):(g&&(g.issues=y.issues.length?ka(y.issues):Du),y)};n._zod.parse=a,n._zod.run===r&&(n._zod.run=a)})}};function X0(){return Z0}function q0(n,e){const t=n[Cc]?.backEdges;return t!==void 0&&pf(e)&&t.has(e)}const j0=()=>{const n={string:{unit:"characters",verb:"to have"},file:{unit:"bytes",verb:"to have"},array:{unit:"items",verb:"to have"},set:{unit:"items",verb:"to have"},map:{unit:"entries",verb:"to have"}};function e(o){return n[o]??null}const t={regex:"input",email:"email address",url:"URL",emoji:"emoji",uuid:"UUID",uuidv4:"UUIDv4",uuidv6:"UUIDv6",nanoid:"nanoid",guid:"GUID",cuid:"cuid",cuid2:"cuid2",ulid:"ULID",xid:"XID",ksuid:"KSUID",datetime:"ISO datetime",date:"ISO date",time:"ISO time",duration:"ISO duration",ipv4:"IPv4 address",ipv6:"IPv6 address",mac:"MAC address",cidrv4:"IPv4 range",cidrv6:"IPv6 range",base64:"base64-encoded string",base64url:"base64url-encoded string",json_string:"JSON string",e164:"E.164 number",currency_code:"currency code",credit_card:"credit card number",iban:"IBAN",jwt:"JWT",template_literal:"input"},i={nan:"NaN"};function s(o,r){return o==="number"&&typeof r=="number"&&!Number.isFinite(r)?String(r):i[o]??o}return o=>{switch(o.code){case"invalid_type":{const r=s(o.expected),a=bm(o.input),c=s(a,o.input);return`Invalid input: expected ${r}, received ${c}`}case"invalid_value":return o.values.length===1?`Invalid input: expected ${Wd(o.values[0])}`:`Invalid option: expected one of ${gu(o.values,"|")}`;case"too_big":{const r=o.exact?"exactly ":o.inclusive?"<=":"<",a=e(o.origin);return a?`Too big: expected ${o.origin??"value"} to have ${r}${o.maximum.toString()} ${a.unit??"elements"}`:`Too big: expected ${o.origin??"value"} to be ${r}${o.maximum.toString()}`}case"too_small":{const r=o.exact?"exactly ":o.inclusive?">=":">",a=e(o.origin);return a?`Too small: expected ${o.origin} to have ${r}${o.minimum.toString()} ${a.unit}`:`Too small: expected ${o.origin} to be ${r}${o.minimum.toString()}`}case"invalid_format":{const r=o;return r.format==="starts_with"?`Invalid string: must start with "${r.prefix}"`:r.format==="ends_with"?`Invalid string: must end with "${r.suffix}"`:r.format==="includes"?`Invalid string: must include "${r.includes}"`:r.format==="regex"?`Invalid string: must match pattern ${r.pattern}`:`Invalid ${t[r.format]??o.format}`}case"not_multiple_of":return`Invalid number: must be a multiple of ${o.divisor}`;case"unrecognized_keys":return`Unrecognized key${o.keys.length>1?"s":""}: ${gu(o.keys,", ")}`;case"invalid_key":return`Invalid key in ${o.origin}`;case"invalid_union":return o.options&&Array.isArray(o.options)&&o.options.length>0?`Invalid discriminator value. Expected ${o.options.map(a=>`'${a}'`).join(" | ")}`:o.inclusive===!1?"Invalid input: more than one option matched":"Invalid input";case"invalid_element":return`Invalid value in ${o.origin}`;default:return"Invalid input"}}};function Y0(){return{localeError:j0()}}var ku;class J0{constructor(){this._map=new WeakMap,this._idmap=new Map}add(e,...t){const i=t[0];return this._map.set(e,i),i&&typeof i=="object"&&"id"in i&&this._idmap.set(i.id,e),this}clear(){return this._map=new WeakMap,this._idmap=new Map,this}remove(e){const t=this._map.get(e);return t&&typeof t=="object"&&"id"in t&&this._idmap.delete(t.id),this._map.delete(e),this}get(e){const t=e._zod.parent;if(t){const i={...this.get(t)??{}};delete i.id;const s={...i,...this._map.get(e)};return Object.keys(s).length?s:void 0}return this._map.get(e)}has(e){return this._map.has(e)}}function K0(){return new J0}(ku=globalThis).__zod_globalRegistry??(ku.__zod_globalRegistry=K0());const xo=globalThis.__zod_globalRegistry;function gf(n){return n.checks&&(n.checks=[...n.checks]),n}function Q0(n,e){return new n(gf({type:"string",...Oe(e)}))}function ev(n,e){return new n({type:"string",format:"email",check:"string_format",abort:!1,...Oe(e)})}function tv(n,e){return new n({type:"string",format:"guid",check:"string_format",abort:!1,...Oe(e)})}function nv(n,e){return new n({type:"string",format:"uuid",check:"string_format",abort:!1,...Oe(e)})}function iv(n,e){return new n({type:"string",format:"uuid",check:"string_format",abort:!1,version:"v4",...Oe(e)})}function sv(n,e){return new n({type:"string",format:"uuid",check:"string_format",abort:!1,version:"v6",...Oe(e)})}function ov(n,e){return new n({type:"string",format:"uuid",check:"string_format",abort:!1,version:"v7",...Oe(e)})}function rv(n,e){return new n({type:"string",format:"url",check:"string_format",abort:!1,...Oe(e)})}function av(n,e){return new n({type:"string",format:"emoji",check:"string_format",abort:!1,...Oe(e)})}function cv(n,e){return new n({type:"string",format:"nanoid",check:"string_format",abort:!1,...Oe(e)})}function lv(n,e){return new n({type:"string",format:"cuid",check:"string_format",abort:!1,...Oe(e)})}function uv(n,e){return new n({type:"string",format:"cuid2",check:"string_format",abort:!1,...Oe(e)})}function hv(n,e){return new n({type:"string",format:"ulid",check:"string_format",abort:!1,...Oe(e)})}function dv(n,e){return new n({type:"string",format:"xid",check:"string_format",abort:!1,...Oe(e)})}function fv(n,e){return new n({type:"string",format:"ksuid",check:"string_format",abort:!1,...Oe(e)})}function pv(n,e){return new n({type:"string",format:"ipv4",check:"string_format",abort:!1,...Oe(e)})}function mv(n,e){return new n({type:"string",format:"ipv6",check:"string_format",abort:!1,...Oe(e)})}function gv(n,e){return new n({type:"string",format:"cidrv4",check:"string_format",abort:!1,...Oe(e)})}function vv(n,e){return new n({type:"string",format:"cidrv6",check:"string_format",abort:!1,...Oe(e)})}function yv(n,e){return new n({type:"string",format:"base64",check:"string_format",abort:!1,...Oe(e)})}function _v(n,e){return new n({type:"string",format:"base64url",check:"string_format",abort:!1,...Oe(e)})}function bv(n,e){return new n({type:"string",format:"e164",check:"string_format",abort:!1,...Oe(e)})}function xv(n,e){return new n({type:"string",format:"jwt",check:"string_format",abort:!1,...Oe(e)})}function Sv(n,e){return new n({type:"string",format:"datetime",check:"string_format",offset:!1,local:!1,precision:null,...Oe(e)})}function Mv(n,e){return new n({type:"string",format:"date",check:"string_format",...Oe(e)})}function Tv(n,e){return new n({type:"string",format:"time",check:"string_format",precision:null,...Oe(e)})}function wv(n,e){return new n({type:"string",format:"duration",check:"string_format",...Oe(e)})}function Ev(n,e){return new n(gf({type:"number",checks:[],...Oe(e)}))}function Av(n,e){return new n({type:"number",check:"number_format",abort:!1,format:"safeint",...Oe(e)})}function Cv(n,e){return new n({type:"boolean",...Oe(e)})}function Pv(n){return new n({type:"unknown"})}function Rv(n,e){return new n({type:"never",...Oe(e)})}function Nu(n,e){return new Qd({check:"less_than",...Oe(e),value:n,inclusive:!1})}function Na(n,e){return new Qd({check:"less_than",...Oe(e),value:n,inclusive:!0})}function Uu(n,e){return new ef({check:"greater_than",...Oe(e),value:n,inclusive:!1})}function Ua(n,e){return new ef({check:"greater_than",...Oe(e),value:n,inclusive:!0})}function Bu(n,e){return new wg({check:"multiple_of",...Oe(e),value:n})}function vf(n,e){return new Ag({check:"max_length",...Oe(e),maximum:n})}function la(n,e){return new Cg({check:"min_length",...Oe(e),minimum:n})}function yf(n,e){return new Pg({check:"length_equals",...Oe(e),length:n})}function Lv(n,e){return new Rg({check:"string_format",format:"regex",...Oe(e),pattern:n})}function Iv(n){return new Lg({check:"string_format",format:"lowercase",...Oe(n)})}function Dv(n){return new Ig({check:"string_format",format:"uppercase",...Oe(n)})}function kv(n,e){return new Dg({check:"string_format",format:"includes",...Oe(e),includes:n})}function Nv(n,e){return new kg({check:"string_format",format:"starts_with",...Oe(e),prefix:n})}function Uv(n,e){return new Ng({check:"string_format",format:"ends_with",...Oe(e),suffix:n})}function Js(n){return new Ug({check:"overwrite",tx:n})}function Bv(n){return Js(e=>e.normalize(n))}function Ov(){return Js(n=>n.trim())}function zv(){return Js(n=>n.toLowerCase())}function Fv(){return Js(n=>n.toUpperCase())}function Hv(){return Js(n=>am(n))}function Gv(n,e,t){return new n({type:"array",element:e,...Oe(t)})}function Vv(n,e,t){return new n({type:"custom",check:"custom",fn:e,...Oe(t)})}function Wv(n,e){const t=$v(i=>(i.addIssue=s=>{if(typeof s=="string")i.issues.push(ko(s,i.value,t._zod.def));else{const o=s;o.fatal&&(o.continue=!1),o.code??(o.code="custom"),"input"in o||(o.input=i.value),o.inst??(o.inst=t),o.continue??(o.continue=!t._zod.def.abort),i.issues.push(ko(o))}},n(i.value,i)),e);return t}function $v(n,e){const t=new yn({check:"custom",...Oe(e)});return t._zod.check=n,t}function Ao(n,...e){for(const t of e)for(const i of Reflect.ownKeys(t))Object.prototype.propertyIsEnumerable.call(t,i)&&Ni(n,i,t[i]);return n}function _f(n){let e=n?.target??"draft-2020-12";return e==="draft-4"&&(e="draft-04"),e==="draft-7"&&(e="draft-07"),{processors:n.processors??{},metadataRegistry:n?.metadata??xo,target:e,unrepresentable:n?.unrepresentable??"throw",override:n?.override??(()=>{}),io:n?.io??"output",counter:0,seen:new Map,sharedDefsExtractedFor:void 0,sharedEmitDoneFor:void 0,cycles:n?.cycles??"ref",reused:n?.reused??"inline",intersections:[],deferred:[],external:n?.external??void 0}}function Di(n,e,t,i,s){const o=typeof e.unrepresentable=="function"?e.unrepresentable({zodSchema:n,path:i.path,message:s}):e.unrepresentable;if(o==="any")return!1;if(o===void 0||o==="throw")throw new Error(s);return Object.assign(t,o),!0}function Kt(n,e,t={path:[],schemaPath:[]}){var i;const s=n._zod.def,o=e.seen.get(n);if(o)return o.count++,t.schemaPath.includes(n)&&(o.cycle=t.path),o.schema;const r={schema:{},count:1,cycle:void 0,path:t.path};e.seen.set(n,r),e.sharedDefsExtractedFor=void 0,e.sharedEmitDoneFor=void 0;const a=n._zod.toJSONSchema?.();if(a)r.schema=a;else{const u={...t,schemaPath:[...t.schemaPath,n],path:t.path};if(n._zod.processJSONSchema)n._zod.processJSONSchema(e,r.schema,u);else{const h=r.schema,f=e.processors[s.type];if(!f)throw new Error(`[toJSONSchema]: Non-representable type encountered: ${s.type}`);f(n,e,h,u)}const d=n._zod.parent;d&&(r.ref||(r.ref=d),Kt(d,e,u),e.seen.get(d).isParent=!0)}const c=e.metadataRegistry.get(n);return c&&Ao(r.schema,c),e.io==="input"&&ln(n)&&(delete r.schema.examples,delete r.schema.default),e.io==="input"&&"_prefault"in r.schema&&((i=r.schema).default??(i.default=r.schema._prefault)),delete r.schema._prefault,e.seen.get(n).schema}function Ou(n){return n.replace(/~/g,"~0").replace(/\//g,"~1")}function bf(n,e){const t=n.seen.get(e);if(!t)throw new Error("Unprocessed schema. This is a bug in Zod.");if(n.external&&n.sharedDefsExtractedFor===n.external)return;const i=new Map;for(const r of n.seen.entries()){const a=n.metadataRegistry.get(r[0])?.id;if(a){const c=i.get(a);if(c&&c!==r[0])throw new Error(`Duplicate schema id "${a}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);i.set(a,r[0])}}const s=r=>{const a=n.target==="draft-2020-12"?"$defs":"definitions";if(n.external){const d=n.external.registry.get(r[0])?.id,h=n.external.uri??(p=>p);if(d)return{ref:h(d)};const f=r[1].defId??r[1].schema.id??`schema${n.counter++}`;return r[1].defId=f,{defId:f,ref:`${h("__shared")}#/${a}/${Ou(f)}`}}const c="#",l=`${c}/${a}/`;if(r[1]===t&&!r[1].schema.id)return{ref:c};const u=r[1].schema.id??`__schema${n.counter++}`;return{defId:u,ref:l+Ou(u)}},o=r=>{if(r[1].schema.$ref)return;const a=r[1],{ref:c,defId:l}=s(r);a.def={...a.schema},l&&(a.defId=l);const u=a.schema;for(const d in u)delete u[d];u.$ref=c};if(n.cycles==="throw")for(const r of n.seen.entries()){const a=r[1];if(a.cycle)throw new Error(`Cycle detected: #/${a.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`)}for(const r of n.seen.entries()){const a=r[1];if(e===r[0]){o(r);continue}if(n.external){const l=n.external.registry.get(r[0])?.id;if(e!==r[0]&&l){o(r);continue}}if(n.metadataRegistry.get(r[0])?.id){o(r);continue}if(a.cycle){o(r);continue}a.count>1&&n.reused==="ref"&&o(r)}n.external&&(n.sharedDefsExtractedFor=n.external)}function xf(n){const e=n.anyOf;if(!Array.isArray(e)||e.length===0||n.type!==void 0)return;const t=[];for(const i of e){if(!i||typeof i!="object")return;xf(i);const s=Object.keys(i);if(s.length!==1||s[0]!=="type")return;const o=i.type;for(const r of Array.isArray(o)?o:[o]){if(typeof r!="string")return;t.includes(r)||t.push(r)}}delete n.anyOf,n.type=t.length===1?t[0]:t}const Sf=new Set(["type","properties","required","additionalProperties"]),zu=["oneOf","anyOf"];function Fu(n){const e=n.additionalProperties;return e===void 0||e===!1||typeof e!="object"||e===null?null:Object.keys(e).length?e:null}function Pc(n){const e=[];for(const o of n){if(typeof o!="object"||o.type!=="object")return null;for(const r in o)if(!Sf.has(r))return null;e.push(o)}const t={},i=new Set;for(const o of e){for(const r in o.properties){if(Object.prototype.hasOwnProperty.call(t,r))continue;const a=[];for(const l of e){const u=l.properties?.[r]??Fu(l);u!=null&&(a.some(d=>JSON.stringify(d)===JSON.stringify(u))||a.push(u))}const c=a.length===1?a[0]:Pc(a)??{allOf:a};Ni(t,r,c)}for(const r of o.required??[])i.add(r)}const s={type:"object",properties:t};if(i.size&&(s.required=[...i]),e.every(o=>o.additionalProperties===!1))s.additionalProperties=!1;else{const o=[];for(const r of e){const a=Fu(r);a&&!o.some(c=>JSON.stringify(c)===JSON.stringify(a))&&o.push(a)}o.length===1?s.additionalProperties=o[0]:o.length>1&&(s.additionalProperties={allOf:o})}return s}function Zv(n){const e=n.allOf;if(!Array.isArray(e)||e.length<2)return;for(const s of Sf)if(s in n)return;const t=e.filter(s=>zu.some(o=>Array.isArray(s[o])));let i=null;if(!t.length)i=Pc(e);else{const s=t[0],o=zu.find(c=>Array.isArray(s[c]));if(Object.keys(s).length!==1)return;const r=e.filter(c=>c!==s),a=s[o].map(c=>Pc([...r,c]));if(a.some(c=>!c))return;i={[o]:a}}i&&(delete n.allOf,Ao(n,i))}function Mf(n,e){const t=n.seen.get(e);if(!t)throw new Error("Unprocessed schema. This is a bug in Zod.");const i=a=>{const c=n.seen.get(a);if(c.ref===null)return;const l=c.def??c.schema,u={...l},d=c.ref;if(c.ref=null,d){i(d);const f=n.seen.get(d),p=f.schema;if(p.$ref&&(n.target==="draft-07"||n.target==="draft-04"||n.target==="openapi-3.0")?(l.allOf=l.allOf??[],l.allOf.push(p)):Ao(l,p),Ao(l,u),a._zod.parent===d)for(const g in l)g==="$ref"||g==="allOf"||g in u||delete l[g];if(p.$ref&&f.def)for(const g in l)g==="$ref"||g==="allOf"||g in f.def&&JSON.stringify(l[g])===JSON.stringify(f.def[g])&&delete l[g]}const h=a._zod.parent;if(h&&h!==d){i(h);const f=n.seen.get(h);if(f?.schema.$ref&&(l.$ref=f.schema.$ref,f.def))for(const p in l)p==="$ref"||p==="allOf"||p in f.def&&JSON.stringify(l[p])===JSON.stringify(f.def[p])&&delete l[p]}n.override({zodSchema:a,jsonSchema:l,path:c.path??[]})};if(!n.external||n.sharedEmitDoneFor!==n.external){for(const a of[...n.seen.entries()].reverse())i(a[0]);if(n.target!=="openapi-3.0")for(const a of n.seen.entries())xf(a[1].def??a[1].schema);for(const a of n.deferred)a();if(n.intersections.length){const a=new Map;for(const c of n.seen.values())for(const l of[c.schema,c.def]){const u=l?.allOf;if(!Array.isArray(u))continue;const d=a.get(u);d?d.push(l):a.set(u,[l])}for(const c of n.intersections)for(const l of a.get(c)??[])Zv(l)}}const s={};if(n.target==="draft-2020-12"?s.$schema="https://json-schema.org/draft/2020-12/schema":n.target==="draft-07"?s.$schema="http://json-schema.org/draft-07/schema#":n.target==="draft-04"?s.$schema="http://json-schema.org/draft-04/schema#":n.target,n.external?.uri){const a=n.external.registry.get(e)?.id;if(!a)throw new Error("Schema is missing an `id` property");s.$id=n.external.uri(a)}Ao(s,t.defId?t.schema:t.def??t.schema);const o=n.metadataRegistry.get(e)?.id;o!==void 0&&s.id===o&&delete s.id;const r=n.external?.defs??{};if(!n.external||n.sharedEmitDoneFor!==n.external)for(const a of n.seen.entries()){const c=a[1];c.def&&c.defId&&(c.def.id===c.defId&&delete c.def.id,Ni(r,c.defId,c.def))}n.external&&(n.sharedEmitDoneFor=n.external),n.external||Object.keys(r).length>0&&(n.target==="draft-2020-12"?s.$defs=r:s.definitions=r);try{const a=JSON.parse(JSON.stringify(s));return Object.defineProperty(a,"~standard",{value:{...e["~standard"],jsonSchema:{input:ua(e,"input",n.processors),output:ua(e,"output",n.processors)}},enumerable:!1,writable:!1}),a}catch{throw new Error("Error converting schema to JSON.")}}function ln(n,e){const t=e??{seen:new Set};if(t.seen.has(n))return!1;t.seen.add(n);const i=n._zod.def;if(i.type==="transform")return!0;if(i.type==="array")return ln(i.element,t);if(i.type==="set")return ln(i.valueType,t);if(i.type==="lazy")return ln(i.getter(),t);if(i.type==="promise"||i.type==="optional"||i.type==="nonoptional"||i.type==="nullable"||i.type==="readonly"||i.type==="default"||i.type==="prefault"||i.type==="catch")return ln(i.innerType,t);if(i.type==="intersection")return ln(i.left,t)||ln(i.right,t);if(i.type==="record"||i.type==="map")return ln(i.keyType,t)||ln(i.valueType,t);if(i.type==="pipe")return n._zod.traits.has("$ZodCodec")?!0:ln(i.in,t)||ln(i.out,t);if(i.type==="object"){for(const s in i.shape)if(ln(i.shape[s],t))return!0;return!1}if(i.type==="union"){for(const s of i.options)if(ln(s,t))return!0;return!1}if(i.type==="tuple"){for(const s of i.items)if(ln(s,t))return!0;return!!(i.rest&&ln(i.rest,t))}return!1}const Xv=(n,e={})=>t=>{const i=_f({...t,processors:e});return Kt(n,i),bf(i,n),Mf(i,n)},ua=(n,e,t={})=>i=>{const{libraryOptions:s,target:o}=i??{},r=_f({...s??{},target:o,io:e,processors:t});return Kt(n,r),bf(r,n),Mf(r,n)},Gs=(n,e,t)=>{(n[e]===void 0||t>n[e])&&(n[e]=t)},Vs=(n,e,t)=>{(n[e]===void 0||t<n[e])&&(n[e]=t)},Hu=(n,e)=>{Gs(n,"minimum",e),Vs(n,"maximum",e)},Tf=(n,e)=>{n.multipleOf??(n.multipleOf=[]),n.multipleOf.includes(e)||n.multipleOf.push(e)},wf=(n,e)=>{n.patterns??(n.patterns=new Set),n.patterns.add(e)},Ef=(n,e)=>{n.mime=n.mime?n.mime.filter(t=>e.includes(t)):[...e]},Af=(n,e)=>{n.format=e,e.includes("int")&&(n.isInt=!0)},Gu=(n,e)=>Gs(n,"minimum",e.minimum),Vu=(n,e)=>Vs(n,"maximum",e.maximum),Wu=n=>(e,t)=>{Af(e,t.format);const[i,s]=n[t.format];Gs(e,"minimum",i),Vs(e,"maximum",s)},qv={greater_than:(n,e)=>Gs(n,e.inclusive?"minimum":"exclusiveMinimum",e.value),less_than:(n,e)=>Vs(n,e.inclusive?"maximum":"exclusiveMaximum",e.value),multiple_of:(n,e)=>Tf(n,e.value),number_format:Wu($d),bigint_format:Wu(hm),min_length:Gu,max_length:Vu,length_equals:(n,e)=>Hu(n,e.length),min_size:Gu,max_size:Vu,size_equals:(n,e)=>Hu(n,e.size),string_format:(n,e)=>{Af(n,e.format),e.pattern&&wf(n,e.pattern),(e.format==="base64"||e.format==="base64url")&&(n.contentEncoding=e.format),(e.local||e.precision===-1)&&(n.laxFormat=!0)},mime_type:(n,e)=>Ef(n,e.mime)};function Wn(n){const e={},t=n._zod.def,i=n._zod.traits.has("$ZodCheck")?[n,...t.checks??[]]:t.checks??[];for(const o of i)qv[o._zod.def.check]?.(e,o._zod.def);const s=n._zod.bag;s.minimum!==void 0&&Gs(e,"minimum",s.minimum),s.exclusiveMinimum!==void 0&&Gs(e,"exclusiveMinimum",s.exclusiveMinimum),s.maximum!==void 0&&Vs(e,"maximum",s.maximum),s.exclusiveMaximum!==void 0&&Vs(e,"exclusiveMaximum",s.exclusiveMaximum),s.multipleOf!==void 0&&Tf(e,s.multipleOf),s.format!==void 0&&(e.format??(e.format=s.format),s.format.includes("int")&&(e.isInt=!0)),s.mime&&Ef(e,s.mime);for(const o of s.patterns??[])wf(e,o);return e}const jv={guid:"uuid",url:"uri",datetime:"date-time",json_string:"json-string",regex:""},Yv=new Map([[cf,dg],[Nl,fg]]),Jv=n=>Yv.get(n)??n,Kv=(n,e,t,i)=>{const s=t;s.type="string";const{minimum:o,maximum:r,format:a,patterns:c,contentEncoding:l,laxFormat:u}=Wn(n);if(typeof o=="number"&&(s.minLength=o),typeof r=="number"&&(s.maxLength=r),a&&(s.format=jv[a]??a,s.format===""&&delete s.format,(a==="time"||u)&&delete s.format),l&&(s.contentEncoding=l),c&&c.size>0){const d=[...c].map(Jv);d.length===1?s.pattern=d[0].source:d.length>1&&(s.allOf=[...d.map(h=>({...e.target==="draft-07"||e.target==="draft-04"||e.target==="openapi-3.0"?{type:"string"}:{},pattern:h.source}))])}},Qv=(n,e,t,i)=>{const s=t,{minimum:o,maximum:r,multipleOf:a,exclusiveMaximum:c,exclusiveMinimum:l,isInt:u}=Wn(n);s.type=u?"integer":"number";const d=typeof l=="number"&&l>=(o??Number.NEGATIVE_INFINITY),h=typeof c=="number"&&c<=(r??Number.POSITIVE_INFINITY),f=e.target==="draft-04"||e.target==="openapi-3.0";if(d?f?(s.minimum=l,s.exclusiveMinimum=!0):s.exclusiveMinimum=l:typeof o=="number"&&(s.minimum=o),h?f?(s.maximum=c,s.exclusiveMaximum=!0):s.exclusiveMaximum=c:typeof r=="number"&&(s.maximum=r),a){const p=new Set;for(const m of a)Number.isFinite(m)&&m!==0?p.add(Math.abs(m)):Di(n,e,s,i,`A multipleOf divisor of ${m} cannot be represented in JSON Schema`);const[y,...g]=p;y!==void 0&&(s.multipleOf=y),g.length&&(s.allOf=[...s.allOf??[],...g.map(m=>({multipleOf:m}))])}},ey=(n,e,t,i)=>{t.type="boolean"},ty=(n,e,t,i)=>{t.not={}},ny=(n,e,t,i)=>{},iy=(n,e,t,i)=>{const s=n._zod.def,o=Mc(s.entries);if(o.length===0){t.not={};return}o.every(r=>typeof r=="number")&&(t.type="number"),o.every(r=>typeof r=="string")&&(t.type="string"),t.enum=o},sy=(n,e,t,i)=>{const s=n._zod.def;if(s.values.length===0){t.not={};return}const o=[];for(const r of s.values)if(r===void 0){if(Di(n,e,t,i,"Literal `undefined` cannot be represented in JSON Schema"))return}else if(typeof r=="bigint"){if(Di(n,e,t,i,"BigInt literals cannot be represented in JSON Schema"))return;o.push(Number(r))}else o.push(r);if(o.length!==0)if(o.length===1){const r=o[0];t.type=r===null?"null":typeof r,e.target==="draft-04"||e.target==="openapi-3.0"?t.enum=[r]:t.const=r}else o.every(r=>typeof r=="number")&&(t.type="number"),o.every(r=>typeof r=="string")&&(t.type="string"),o.every(r=>typeof r=="boolean")&&(t.type="boolean"),o.every(r=>r===null)&&(t.type="null"),t.enum=o},oy=(n,e,t,i)=>{Di(n,e,t,i,"Custom types cannot be represented in JSON Schema")},ry=(n,e,t,i)=>{Di(n,e,t,i,"Transforms cannot be represented in JSON Schema")},ay=(n,e,t,i)=>{const s=t,o=n._zod.def,{minimum:r,maximum:a}=Wn(n);typeof r=="number"&&(s.minItems=r),typeof a=="number"&&(s.maxItems=a),s.type="array",s.items=Kt(o.element,e,{...i,path:[...i.path,"items"]})};function Rc(n){const e=n._zod.def;return e.type==="pipe"&&e.in._zod.traits.has("$ZodTransform")?Rc(e.out):e.type==="catch"?Rc(e.innerType):n._zod.optin}const cy=(n,e,t,i)=>{const s=t,o=n._zod.def,r=o.shape;if(Object.getOwnPropertySymbols(r).length&&Di(n,e,s,i,"Symbol keys cannot be represented in JSON Schema"))return;s.type="object",s.properties={};for(const l in r)Ni(s.properties,l,Kt(r[l],e,{...i,path:[...i.path,"properties",l]}));const c=[];for(const l of Object.keys(r)){const u=o.shape[l];(e.io==="input"?Rc(u)===void 0:u._zod.optout===void 0)&&c.push(l)}c.length>0&&(s.required=c),o.catchall?._zod.def.type==="never"?s.additionalProperties=!1:o.catchall?o.catchall&&(s.additionalProperties=Kt(o.catchall,e,{...i,path:[...i.path,"additionalProperties"]})):e.io==="output"&&(s.additionalProperties=!1)},ly=(n,e,t,i)=>{const s=n._zod.def,o=s.inclusive===!1,r=s.options.map((a,c)=>Kt(a,e,{...i,path:[...i.path,o?"oneOf":"anyOf",c]}));o?t.oneOf=r:t.anyOf=r},uy=(n,e,t,i)=>{const s=n._zod.def,o=Kt(s.left,e,{...i,path:[...i.path,"allOf",0]}),r=Kt(s.right,e,{...i,path:[...i.path,"allOf",1]}),a=l=>"allOf"in l&&Object.keys(l).length===1,c=[...a(o)?o.allOf:[o],...a(r)?r.allOf:[r]];t.allOf=c,e.intersections.push(c)},hy=(n,e,t,i)=>{const s=n._zod.def,o=Kt(s.innerType,e,i),r=e.seen.get(n);e.target==="openapi-3.0"?(r.ref=s.innerType,t.nullable=!0):t.anyOf=[o,{type:"null"}]},dy=(n,e,t,i)=>{const s=n._zod.def;Kt(s.innerType,e,i);const o=e.seen.get(n);o.ref=s.innerType},Ul=Symbol();function Cf(n,e,t,i,s){let o=!1;const r=JSON.stringify(n,(a,c)=>typeof c!="bigint"?c:(o=!0,null));return o?(Di(e,t,i,s,"BigInt defaults cannot be represented in JSON Schema"),Ul):JSON.parse(r)}const fy=(n,e,t,i)=>{const s=n._zod.def;Kt(s.innerType,e,i);const o=e.seen.get(n);o.ref=s.innerType;const r=Cf(s.defaultValue,n,e,t,i);r!==Ul&&(t.default=r)},py=(n,e,t,i)=>{const s=n._zod.def;Kt(s.innerType,e,i);const o=e.seen.get(n);if(o.ref=s.innerType,e.io!=="input")return;const r=Cf(s.defaultValue,n,e,t,i);r!==Ul&&(t._prefault=r)},my=(n,e,t,i)=>{const s=n._zod.def;Kt(s.innerType,e,i);const o=e.seen.get(n);o.ref=s.innerType;let r;try{r=s.catchValue(void 0)}catch{Di(n,e,t,i,"Dynamic catch values are not supported in JSON Schema");return}t.default=r},gy=(n,e,t,i)=>{const s=n._zod.def,o=s.in._zod.traits.has("$ZodTransform"),r=e.io==="input"?o?s.out:s.in:s.out;Kt(r,e,i);const a=e.seen.get(n);a.ref=r},vy=(n,e,t,i)=>{const s=n._zod.def;Kt(s.innerType,e,i);const o=e.seen.get(n);o.ref=s.innerType,t.readOnly=!0},Pf=(n,e,t,i)=>{const s=n._zod.def;Kt(s.innerType,e,i);const o=e.seen.get(n);o.ref=s.innerType},$u=new WeakSet([Object.prototype,Error.prototype]);function cr(n,e,t){Object.defineProperty(n,e,{configurable:!0,enumerable:!1,get(){const i=t(this);return Object.defineProperty(this,e,{value:i,configurable:!0,writable:!0}),i},set(i){Object.defineProperty(this,e,{value:i,configurable:!0,writable:!0})}})}const yy=(n,e)=>{Dm.init(n,e),n.name="ZodError";const t=Object.getPrototypeOf(n);$u.has(t)||($u.add(t),cr(t,"format",i=>s=>Um(i,s)),cr(t,"flatten",i=>s=>Nm(i,s)),cr(t,"addIssue",i=>s=>{i.issues.push(s),i.message=JSON.stringify(i.issues,Tc,2)}),cr(t,"addIssues",i=>s=>{i.issues.push(...s),i.message=JSON.stringify(i.issues,Tc,2)}),Object.defineProperty(t,"isEmpty",{configurable:!0,enumerable:!1,get(){return this.issues.length===0}}))},In=ie("ZodError",yy,void 0,{Parent:Error}),_y=Pl(In),by=Rl(In),xy=Ll(In),Sy=Il(In),My=Gm(In),Ty=Vm(In),wy=Wm(In),Ey=$m(In),Ay=Zm(In),Cy=Xm(In),Py=qm(In),Ry=jm(In);function Ly(){jn.localeError||Bi(Y0())}function Bl(){jn.memoizer||Bi({memoizer:X0()})}const Ft=ie("ZodType",(n,e)=>(Ly(),zt.init(n,e),n.def=e,n.type=e.type,n),{check(...n){const e=this.def;return this.clone(Mn(e,{checks:[...e.checks??[],...n.map(t=>typeof t=="function"?{_zod:{check:t,def:{check:"custom"},onattach:[]}}:t)]}),{parent:!0})},with(...n){return this.check(...n)},clone(n,e){return Ui(this,n,e)},brand(){return this},register(n,e){return n.add(this,e),this},refine(n,e){return this.check(C_(n,e))},superRefine(n,e){return this.check(P_(n,e))},overwrite(n){return this.check(Js(n))},optional(){return qu(this)},exactOptional(){return m_(this)},nullable(){return ju(this)},nullish(){return qu(ju(this))},nonoptional(n){return x_(this,n)},array(){return If(this)},or(n){return Xr([this,n])},and(n){return h_(this,n)},transform(n){return Yu(this,p_(n))},default(n){return y_(this,n)},prefault(n){return b_(this,n)},catch(n){return M_(this,n)},pipe(n){return Yu(this,n)},readonly(){return E_(this)},describe(n){const e=this.clone();return xo.add(e,{description:n}),e},meta(...n){if(n.length===0)return xo.get(this);const e=this.clone();return xo.add(e,n[0]),e},isOptional(){return this.safeParse(void 0).success},isNullable(){return this.safeParse(null).success},apply(n,...e){return e.length===0?n(this):n(this,...e)},get"~standard"(){return qd(this,"~standard",{...nf(this),jsonSchema:{input:ua(this,"input"),output:ua(this,"output")}})},set"~standard"(n){Ii(this,"~standard",n)},parse:function n(e,t){return _y(this,e,t,{callee:n})},parseAsync:async function n(e,t){return await by(this,e,t,{callee:n})},safeParse(n,e){return xy(this,n,e)},async safeParseAsync(n,e){return Sy(this,n,e)},get spa(){return this?.safeParseAsync},set spa(n){Ii(this,"spa",n)},validate(n,e){return zm(this,n,e)},validateAsync(n,e){return Hm(this,n,e)},encode:function n(e,t){return My(this,e,t,{callee:n})},decode:function n(e,t){return Ty(this,e,t,{callee:n})},encodeAsync:async function n(e,t){return await wy(this,e,t,{callee:n})},decodeAsync:async function n(e,t){return await Ey(this,e,t,{callee:n})},safeEncode(n,e){return Ay(this,n,e)},safeDecode(n,e){return Cy(this,n,e)},async safeEncodeAsync(n,e){return Py(this,n,e)},async safeDecodeAsync(n,e){return Ry(this,n,e)},toJSONSchema(n){return Xv(this,{})(n)},get description(){return xo.get(this)?.description},get _def(){return this._zod.def}}),Rf=ie("_ZodString",(n,e)=>{kl.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>Kv(n,t,i)},jd({format:n=>Wn(n).format??null,minLength:n=>Wn(n).minimum??null,maxLength:n=>Wn(n).maximum??null},{regex(...n){return this.check(Lv(...n))},includes(...n){return this.check(kv(...n))},startsWith(...n){return this.check(Nv(...n))},endsWith(...n){return this.check(Uv(...n))},min(...n){return this.check(la(...n))},max(...n){return this.check(vf(...n))},length(...n){return this.check(yf(...n))},nonempty(...n){return this.check(la(1,...n))},lowercase(n){return this.check(Iv(n))},uppercase(n){return this.check(Dv(n))},trim(){return this.check(Ov())},normalize(...n){return this.check(Bv(...n))},toLowerCase(){return this.check(zv())},toUpperCase(){return this.check(Fv())},slugify(){return this.check(Hv())}})),Iy=ie("ZodString",(n,e)=>{kl.init(n,e),Rf.init(n,e)},{email(n){return this.check(ev(By,n))},url(n){return this.check(rv(zy,n))},jwt(n){return this.check(xv(e_,n))},emoji(n){return this.check(av(Fy,n))},guid(n){return this.check(tv(Oy,n))},uuid(n){return this.check(nv(lr,n))},uuidv4(n){return this.check(iv(lr,n))},uuidv6(n){return this.check(sv(lr,n))},uuidv7(n){return this.check(ov(lr,n))},nanoid(n){return this.check(cv(Hy,n))},cuid(n){return this.check(lv(Gy,n))},cuid2(n){return this.check(uv(Vy,n))},ulid(n){return this.check(hv(Wy,n))},base64(n){return this.check(yv(Jy,n))},base64url(n){return this.check(_v(Ky,n))},xid(n){return this.check(dv($y,n))},ksuid(n){return this.check(fv(Zy,n))},ipv4(n){return this.check(pv(Xy,n))},ipv6(n){return this.check(mv(qy,n))},cidrv4(n){return this.check(gv(jy,n))},cidrv6(n){return this.check(vv(Yy,n))},e164(n){return this.check(bv(Qy,n))},datetime(n){return this.check(Sv(Dy,n))},date(n){return this.check(Mv(ky,n))},time(n){return this.check(Tv(Ny,n))},duration(n){return this.check(wv(Uy,n))}});function So(n){return Q0(Iy,n)}const kt=ie("ZodStringFormat",(n,e)=>{Lt.init(n,e),Rf.init(n,e)}),Dy=ie("ZodISODateTime",(n,e)=>{n0.init(n,e),kt.init(n,e)}),ky=ie("ZodISODate",(n,e)=>{i0.init(n,e),kt.init(n,e)}),Ny=ie("ZodISOTime",(n,e)=>{s0.init(n,e),kt.init(n,e)}),Uy=ie("ZodISODuration",(n,e)=>{o0.init(n,e),kt.init(n,e)}),By=ie("ZodEmail",(n,e)=>{Gg.init(n,e),kt.init(n,e)}),Oy=ie("ZodGUID",(n,e)=>{Fg.init(n,e),kt.init(n,e)}),lr=ie("ZodUUID",(n,e)=>{Hg.init(n,e),kt.init(n,e)}),zy=ie("ZodURL",(n,e)=>{qg.init(n,e),kt.init(n,e)}),Fy=ie("ZodEmoji",(n,e)=>{jg.init(n,e),kt.init(n,e)}),Hy=ie("ZodNanoID",(n,e)=>{Yg.init(n,e),kt.init(n,e)}),Gy=ie("ZodCUID",(n,e)=>{Jg.init(n,e),kt.init(n,e)}),Vy=ie("ZodCUID2",(n,e)=>{Kg.init(n,e),kt.init(n,e)}),Wy=ie("ZodULID",(n,e)=>{Qg.init(n,e),kt.init(n,e)}),$y=ie("ZodXID",(n,e)=>{e0.init(n,e),kt.init(n,e)}),Zy=ie("ZodKSUID",(n,e)=>{t0.init(n,e),kt.init(n,e)}),Xy=ie("ZodIPv4",(n,e)=>{r0.init(n,e),kt.init(n,e)}),qy=ie("ZodIPv6",(n,e)=>{c0.init(n,e),kt.init(n,e)}),jy=ie("ZodCIDRv4",(n,e)=>{l0.init(n,e),kt.init(n,e)}),Yy=ie("ZodCIDRv6",(n,e)=>{h0.init(n,e),kt.init(n,e)}),Jy=ie("ZodBase64",(n,e)=>{d0.init(n,e),kt.init(n,e)}),Ky=ie("ZodBase64URL",(n,e)=>{p0.init(n,e),kt.init(n,e)}),Qy=ie("ZodE164",(n,e)=>{m0.init(n,e),kt.init(n,e)}),e_=ie("ZodJWT",(n,e)=>{v0.init(n,e),kt.init(n,e)}),Lf=ie("ZodNumber",(n,e)=>{lf.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>Qv(n,t,i,s),n.isFinite=!0},jd({minValue:n=>{const{minimum:e,exclusiveMinimum:t}=Wn(n);return Math.max(e??Number.NEGATIVE_INFINITY,t??Number.NEGATIVE_INFINITY)},maxValue:n=>{const{maximum:e,exclusiveMaximum:t}=Wn(n);return Math.min(e??Number.POSITIVE_INFINITY,t??Number.POSITIVE_INFINITY)},isInt:n=>{const{isInt:e,multipleOf:t}=Wn(n);return!!e||!!t?.some(Number.isSafeInteger)},format:n=>Wn(n).format??null},{gt(n,e){return this.check(Uu(n,e))},gte(n,e){return this.check(Ua(n,e))},min(n,e){return this.check(Ua(n,e))},lt(n,e){return this.check(Nu(n,e))},lte(n,e){return this.check(Na(n,e))},max(n,e){return this.check(Na(n,e))},int(n){return this.check(Zu(n))},safe(n){return this.check(Zu(n))},positive(n){return this.check(Uu(0,n))},nonnegative(n){return this.check(Ua(0,n))},negative(n){return this.check(Nu(0,n))},nonpositive(n){return this.check(Na(0,n))},multipleOf(n,e){return this.check(Bu(n,e))},step(n,e){return this.check(Bu(n,e))},finite(){return this}}));function St(n){return Ev(Lf,n)}const t_=ie("ZodNumberFormat",(n,e)=>{y0.init(n,e),Lf.init(n,e)});function Zu(n){return Av(t_,n)}const n_=ie("ZodBoolean",(n,e)=>{_0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>ey(n,t,i)});function Gn(n){return Cv(n_,n)}const i_=ie("ZodUnknown",(n,e)=>{b0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>ny()});function Xu(){return Pv(i_)}const s_=ie("ZodNever",(n,e)=>{x0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>ty(n,t,i)});function o_(n){return Rv(s_,n)}const r_=ie("ZodArray",(n,e)=>{Bl(),T0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>ay(n,t,i,s),n.element=e.element},{min(n,e){return this.check(la(n,e))},nonempty(n){return this.check(la(1,n))},max(n,e){return this.check(vf(n,e))},length(n,e){return this.check(yf(n,e))},unwrap(){return this.element}});function If(n,e){return Gv(r_,n,e)}const a_=ie("ZodObject",(n,e)=>{Bl(),A0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>cy(n,t,i,s),wm(n,"shape",t=>t._zod.def.shape,!1)},{keyof(){return Ol(Object.keys(this._zod.def.shape))},catchall(n){return this.clone(Mn(this._zod.def,{catchall:n}))},passthrough(){return this.clone(Mn(this._zod.def,{catchall:Xu()}))},loose(){return this.clone(Mn(this._zod.def,{catchall:Xu()}))},strict(){return this.clone(Mn(this._zod.def,{catchall:o_()}))},strip(){return this.clone(Mn(this._zod.def,{catchall:void 0}))},extend(n){return pm(this,n)},safeExtend(n){return mm(this,n)},merge(n){return gm(this,n)},pick(n){return dm(this,n)},omit(n){return fm(this,n)},partial(...n){return vu(kf,this,n[0])},exactPartial(...n){return vu(Nf,this,n[0],"exactPartial")},required(...n){return vm(Uf,this,n[0])}});function Jt(n,e){const t={type:"object",shape:n??{},...Oe(e)};return new a_(t)}const Df=ie("ZodUnion",(n,e)=>{df.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>ly(n,t,i,s),n.options=e.options});function Xr(n,e){return new Df({type:"union",options:n,...Oe(e)})}const c_=ie("ZodDiscriminatedUnion",(n,e)=>{Df.init(n,e),P0.init(n,e)});function l_(n,e,t){return new c_({type:"union",options:e,discriminator:n,...Oe(t)})}const u_=ie("ZodIntersection",(n,e)=>{R0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>uy(n,t,i,s)});function h_(n,e){return new u_({type:"intersection",left:n,right:e})}const Lc=ie("ZodEnum",(n,e)=>{L0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(i,s,o)=>iy(n,i,s),n.enum=e.entries,n.options=[...n._zod.values];const t=new Set(Object.keys(e.entries));n.extract=(i,s)=>{const o={};for(const r of i)if(t.has(r))o[r]=e.entries[r];else throw new Error(`Key ${r} not found in enum`);return new Lc({...e,checks:[],...Oe(s),entries:o})},n.exclude=(i,s)=>{const o={...e.entries};for(const r of i)if(t.has(r))delete o[r];else throw new Error(`Key ${r} not found in enum`);return new Lc({...e,checks:[],...Oe(s),entries:o})}});function Ol(n,e){const t=Array.isArray(n)?Object.fromEntries(n.map(i=>[i,i])):n;return new Lc({type:"enum",entries:t,...Oe(e)})}const d_=ie("ZodLiteral",(n,e)=>{I0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>sy(n,t,i,s),n.values=new Set(e.values),Object.defineProperty(n,"value",{get(){if(e.values.length>1)throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");return e.values[0]}})});function Nt(n,e){return new d_({type:"literal",values:Array.isArray(n)?n:[n],...Oe(e)})}const f_=ie("ZodTransform",(n,e)=>{Bl(),D0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>ry(n,t,i,s),n._zod.parse=(t,i)=>{if(i.direction==="backward")throw new Yd(n.constructor.name);t.addIssue=o=>{if(typeof o=="string")t.issues.push(ko(o,t.value,e));else{const r=o;r.fatal&&(r.continue=!1),r.code??(r.code="custom"),"input"in r||(r.input=t.value),r.inst??(r.inst=n),t.issues.push(ko(r))}};const s=e.transform(t.value,t);return s instanceof Promise?s.then(o=>(t.value=o,t)):(t.value=s,t)}});function p_(n){return new f_({type:"transform",transform:n})}const kf=ie("ZodOptional",(n,e)=>{ff.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>Pf(n,t,i,s),n.unwrap=()=>n._zod.def.innerType});function qu(n){return new kf({type:"optional",innerType:n})}const Nf=ie("ZodExactOptional",(n,e)=>{k0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>Pf(n,t,i,s),n.unwrap=()=>n._zod.def.innerType});function m_(n){return new Nf({type:"optional",innerType:n})}const g_=ie("ZodNullable",(n,e)=>{N0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>hy(n,t,i,s),n.unwrap=()=>n._zod.def.innerType});function ju(n){return new g_({type:"nullable",innerType:n})}const v_=ie("ZodDefault",(n,e)=>{U0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>fy(n,t,i,s),n.unwrap=()=>n._zod.def.innerType,n.removeDefault=n.unwrap});function y_(n,e){return new v_({type:"default",innerType:n,get defaultValue(){return typeof e=="function"?e():Vd(e)}})}const __=ie("ZodPrefault",(n,e)=>{B0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>py(n,t,i,s),n.unwrap=()=>n._zod.def.innerType});function b_(n,e){return new __({type:"prefault",innerType:n,get defaultValue(){return typeof e=="function"?e():Vd(e)}})}const Uf=ie("ZodNonOptional",(n,e)=>{O0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>dy(n,t,i,s),n.unwrap=()=>n._zod.def.innerType});function x_(n,e){return new Uf({type:"nonoptional",innerType:n,...Oe(e)})}const S_=ie("ZodCatch",(n,e)=>{z0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>my(n,t,i,s),n.unwrap=()=>n._zod.def.innerType,n.removeCatch=n.unwrap});function M_(n,e){return new S_({type:"catch",innerType:n,catchValue:typeof e=="function"?e:Am(e)})}const T_=ie("ZodPipe",(n,e)=>{F0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>gy(n,t,i,s),n.in=e.in,n.out=e.out});function Yu(n,e){return new T_({type:"pipe",in:n,out:e})}const w_=ie("ZodReadonly",(n,e)=>{H0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>vy(n,t,i,s),n.unwrap=()=>n._zod.def.innerType});function E_(n){return new w_({type:"readonly",innerType:n})}const A_=ie("ZodCustom",(n,e)=>{G0.init(n,e),Ft.init(n,e),n._zod.processJSONSchema=(t,i,s)=>oy(n,t,i,s)});function C_(n,e={}){return Vv(A_,n,e)}function P_(n,e){return Wv(n,e)}const pn=I.net.protocolVersion,Ju=Jt({teamFormat:Xr([Nt(1),Nt(2),Nt(3),Nt(4)]),difficulty:Ol(["easy","medium","hard"]),pointsPerSet:Xr([Nt(15),Nt(25)]),bestOf:Xr([Nt(1),Nt(3)]),switchSides:Gn(),isPublic:Gn().default(!0),fillWithBots:Gn().default(!0)}),R_=Jt({moveX:St().finite(),moveZ:St().finite(),jump:Gn(),dive:Gn(),primaryAction:Gn(),primaryHeld:Gn(),secondaryAction:Gn(),secondaryHeld:Gn().default(!1),aimX:St().finite(),aimDepth:St().finite(),setTargetX:St().finite().default(0),setTargetZ:St().finite().default(.12)}),L_=Jt({seq:St().int().nonnegative(),tick:St().int().nonnegative(),input:R_});Jt({t:So(),v:St().int()});l_("t",[Jt({t:Nt("hello"),v:St().int(),clientId:So().min(4).max(64),name:So().min(1).max(32),protocolVersion:St().int()}),Jt({t:Nt("create_room"),v:St().int(),config:Ju}),Jt({t:Nt("join_room"),v:St().int(),code:So().min(3).max(10)}),Jt({t:Nt("leave_room"),v:St().int()}),Jt({t:Nt("quick_match"),v:St().int()}),Jt({t:Nt("choose_slot"),v:St().int(),team:Ol(["A","B"]),slotIndex:St().int().min(0).max(3)}),Jt({t:Nt("set_ready"),v:St().int(),ready:Gn()}),Jt({t:Nt("update_room_config"),v:St().int(),config:Ju}),Jt({t:Nt("start_match"),v:St().int()}),Jt({t:Nt("input"),v:St().int(),inputs:If(L_).min(1).max(6)}),Jt({t:Nt("ping"),v:St().int(),clientTime:St().finite()}),Jt({t:Nt("chat"),v:St().int(),text:So().min(1).max(200)}),Jt({t:Nt("request_rematch"),v:St().int()}),Jt({t:Nt("pause_vote"),v:St().int()})]);const I_={};function D_(){const n=I_?.VITE_WS_URL;return n&&n.trim().length>0?n.trim():typeof window<"u"&&window.location?`${window.location.protocol==="https:"?"wss:":"ws:"}//${window.location.host}/ws`:`ws://localhost:${I.net.defaultServerPort}`}class k_{ws=null;url;clientId;playerName;callbacks;status="disconnected";intentionalClose=!1;reconnectAttempts=0;reconnectTimer=null;pingTimer=null;rttMs=0;simSettings={latencyMs:0,lossPercent:0};packetSizes=[];snapshotTimes=[];delayedTimers=new Set;constructor(e,t,i={},s=D_()){this.clientId=e,this.playerName=t,this.callbacks=i,this.url=s}getStatus(){return this.status}getClientId(){return this.clientId}setPlayerName(e){this.playerName=e}setCallbacks(e){this.callbacks={...this.callbacks,...e}}setNetSim(e){this.simSettings={latencyMs:Math.max(0,Math.min(500,e.latencyMs)),lossPercent:Math.max(0,Math.min(40,e.lossPercent))}}getSnapshotsPerSec(e=performance.now()){const t=e-1e3;for(;this.snapshotTimes.length>0&&this.snapshotTimes[0]<t;)this.snapshotTimes.shift();return this.snapshotTimes.length}getAvgPacketBytes(){if(this.packetSizes.length===0)return 0;let e=0;for(const t of this.packetSizes)e+=t;return Math.round(e/this.packetSizes.length)}connect(){if(!(this.ws&&(this.ws.readyState===WebSocket.OPEN||this.ws.readyState===WebSocket.CONNECTING))){this.intentionalClose=!1,this.setStatus(this.reconnectAttempts>0?"reconnecting":"connecting");try{this.ws=new WebSocket(this.url)}catch{this.scheduleReconnect();return}this.ws.addEventListener("open",()=>{this.reconnectAttempts=0,this.setStatus("connected"),this.sendRaw({t:"hello",v:pn,clientId:this.clientId,name:this.playerName,protocolVersion:pn}),this.startPingLoop()}),this.ws.addEventListener("message",e=>{const t=tm(e.data);if(!t)return;this.recordPacketSize(t.byteLength);const i=t.data;if(!i||typeof i.t!="string"||i.t==="snapshot"&&this.simSettings.lossPercent>0&&Math.random()*100<this.simSettings.lossPercent)return;const o=this.simSettings.latencyMs*.5;if(o>0&&(i.t==="snapshot"||i.t==="events"||i.t==="pong")){const r=setTimeout(()=>{this.delayedTimers.delete(r),this.dispatchMessage(i)},o);this.delayedTimers.add(r)}else this.dispatchMessage(i)}),this.ws.addEventListener("close",()=>{this.stopPingLoop(),this.ws=null,this.intentionalClose?this.setStatus("disconnected"):this.scheduleReconnect()}),this.ws.addEventListener("error",()=>{})}}disconnect(){this.intentionalClose=!0,this.stopPingLoop(),this.reconnectTimer!==null&&(clearTimeout(this.reconnectTimer),this.reconnectTimer=null);for(const e of this.delayedTimers)clearTimeout(e);if(this.delayedTimers.clear(),this.ws){try{this.ws.close(1e3,"Client disconnected")}catch{}this.ws=null}this.reconnectAttempts=0,this.setStatus("disconnected")}createRoom(e){this.sendRaw({t:"create_room",v:pn,config:e})}joinRoom(e){this.sendRaw({t:"join_room",v:pn,code:e.trim().toUpperCase()})}leaveRoom(){this.sendRaw({t:"leave_room",v:pn})}quickMatch(){this.sendRaw({t:"quick_match",v:pn})}chooseSlot(e,t){this.sendRaw({t:"choose_slot",v:pn,team:e,slotIndex:t})}setReady(e){this.sendRaw({t:"set_ready",v:pn,ready:e})}updateRoomConfig(e){this.sendRaw({t:"update_room_config",v:pn,config:e})}startMatch(){this.sendRaw({t:"start_match",v:pn})}sendChat(e){this.sendRaw({t:"chat",v:pn,text:e})}requestRematch(){this.sendRaw({t:"request_rematch",v:pn})}sendInputs(e){if(e.length===0||this.simSettings.lossPercent>0&&Math.random()*100<this.simSettings.lossPercent)return;const t={t:"input",v:pn,inputs:e},i=this.simSettings.latencyMs*.5;if(i>0){const s=setTimeout(()=>{this.delayedTimers.delete(s),this.sendRaw(t)},i);this.delayedTimers.add(s)}else this.sendRaw(t)}sendRaw(e){if(!(!this.ws||this.ws.readyState!==WebSocket.OPEN))try{this.ws.send(em(e))}catch{}}dispatchMessage(e){switch(e.t){case"welcome":this.callbacks.onWelcome?.(e.clientId,e.serverTime);break;case"error":this.callbacks.onError?.(e.code,e.message);break;case"room_state":this.callbacks.onRoomState?.(e.room);break;case"match_start":this.callbacks.onMatchStart?.(e.yourPlayerId,e.initialState,e.serverTick);break;case"snapshot":{const t=performance.now();this.snapshotTimes.push(t),this.callbacks.onSnapshot?.(e.tick,e.lastProcessedSeq,e.state,t);break}case"events":this.callbacks.onEvents?.(e.tick,e.events);break;case"pong":{const t=Math.max(0,performance.now()-e.clientTime);this.rttMs=this.rttMs===0?Math.round(t):Math.round(this.rttMs*.7+t*.3);break}case"match_end":this.callbacks.onMatchEnd?.(e.finalState,e.rematchVotes);break;case"player_left":this.callbacks.onPlayerLeft?.(e.playerId,e.name);break;case"player_reconnected":this.callbacks.onPlayerReconnected?.(e.playerId,e.name);break;case"chat":this.callbacks.onChat?.(e.message);break}}startPingLoop(){this.stopPingLoop();const e=()=>{this.sendRaw({t:"ping",v:pn,clientTime:performance.now()})};e(),this.pingTimer=setInterval(e,I.net.clientPingIntervalMs)}stopPingLoop(){this.pingTimer!==null&&(clearInterval(this.pingTimer),this.pingTimer=null)}scheduleReconnect(){if(this.reconnectTimer!==null)return;this.setStatus("reconnecting");const e=Math.min(I.net.reconnectMaxMs,I.net.reconnectBaseMs*Math.pow(2,this.reconnectAttempts));this.reconnectAttempts++,this.reconnectTimer=setTimeout(()=>{this.reconnectTimer=null,this.intentionalClose||this.connect()},e)}setStatus(e){this.status!==e&&(this.status=e,this.callbacks.onStatusChange?.(e))}recordPacketSize(e){this.packetSizes.push(e),this.packetSizes.length>40&&this.packetSizes.shift()}}/**
 * @license
 * Copyright 2010-2025 Three.js Authors
 * SPDX-License-Identifier: MIT
 */const zl="175",N_=0,Ku=1,U_=2,Fl=1,Bf=2,si=3,ki=0,on=1,Je=2,Pi=0,Us=1,Qu=2,eh=3,th=4,B_=5,qi=100,O_=101,z_=102,F_=103,H_=104,G_=200,V_=201,W_=202,$_=203,Ic=204,Dc=205,Z_=206,X_=207,q_=208,j_=209,Y_=210,J_=211,K_=212,Q_=213,eb=214,kc=0,Nc=1,Uc=2,Ws=3,Bc=4,Oc=5,zc=6,Fc=7,Of=0,tb=1,nb=2,Ri=0,ib=1,sb=2,ob=3,zf=4,rb=5,ab=6,cb=7,Ff=300,$s=301,Zs=302,Hc=303,Gc=304,Sa=306,gn=1e3,Ei=1001,Vc=1002,Hn=1003,lb=1004,ur=1005,$n=1006,Ba=1007,Yi=1008,di=1009,Hf=1010,Gf=1011,No=1012,Hl=1013,ts=1014,ai=1015,$o=1016,Gl=1017,Vl=1018,Uo=1020,Vf=35902,Wf=1021,$f=1022,Fn=1023,Zf=1024,Xf=1025,Bo=1026,Oo=1027,qf=1028,Wl=1029,jf=1030,$l=1031,Zl=1033,qr=33776,jr=33777,Yr=33778,Jr=33779,Wc=35840,$c=35841,Zc=35842,Xc=35843,qc=36196,jc=37492,Yc=37496,Jc=37808,Kc=37809,Qc=37810,el=37811,tl=37812,nl=37813,il=37814,sl=37815,ol=37816,rl=37817,al=37818,cl=37819,ll=37820,ul=37821,Kr=36492,hl=36494,dl=36495,Yf=36283,fl=36284,pl=36285,ml=36286,ub=3200,hb=3201,Jf=0,db=1,Ti="",Bt="srgb",Xs="srgb-linear",ha="linear",xt="srgb",ds=7680,nh=519,fb=512,pb=513,mb=514,Kf=515,gb=516,vb=517,yb=518,_b=519,gl=35044,ih="300 es",ci=2e3,da=2001;class Ks{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});const i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){const i=this._listeners;return i===void 0?!1:i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){const i=this._listeners;if(i===void 0)return;const s=i[e];if(s!==void 0){const o=s.indexOf(t);o!==-1&&s.splice(o,1)}}dispatchEvent(e){const t=this._listeners;if(t===void 0)return;const i=t[e.type];if(i!==void 0){e.target=this;const s=i.slice(0);for(let o=0,r=s.length;o<r;o++)s[o].call(this,e);e.target=null}}}const tn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];let sh=1234567;const Bs=Math.PI/180,zo=180/Math.PI;function Xn(){const n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(tn[n&255]+tn[n>>8&255]+tn[n>>16&255]+tn[n>>24&255]+"-"+tn[e&255]+tn[e>>8&255]+"-"+tn[e>>16&15|64]+tn[e>>24&255]+"-"+tn[t&63|128]+tn[t>>8&255]+"-"+tn[t>>16&255]+tn[t>>24&255]+tn[i&255]+tn[i>>8&255]+tn[i>>16&255]+tn[i>>24&255]).toLowerCase()}function ot(n,e,t){return Math.max(e,Math.min(t,n))}function Xl(n,e){return(n%e+e)%e}function bb(n,e,t,i,s){return i+(n-e)*(s-i)/(t-e)}function xb(n,e,t){return n!==e?(t-n)/(e-n):0}function Co(n,e,t){return(1-t)*n+t*e}function Sb(n,e,t,i){return Co(n,e,1-Math.exp(-t*i))}function Mb(n,e=1){return e-Math.abs(Xl(n,e*2)-e)}function Tb(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function wb(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function Eb(n,e){return n+Math.floor(Math.random()*(e-n+1))}function Ab(n,e){return n+Math.random()*(e-n)}function Cb(n){return n*(.5-Math.random())}function Pb(n){n!==void 0&&(sh=n);let e=sh+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function Rb(n){return n*Bs}function Lb(n){return n*zo}function Ib(n){return(n&n-1)===0&&n!==0}function Db(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function kb(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function Nb(n,e,t,i,s){const o=Math.cos,r=Math.sin,a=o(t/2),c=r(t/2),l=o((e+i)/2),u=r((e+i)/2),d=o((e-i)/2),h=r((e-i)/2),f=o((i-e)/2),p=r((i-e)/2);switch(s){case"XYX":n.set(a*u,c*d,c*h,a*l);break;case"YZY":n.set(c*h,a*u,c*d,a*l);break;case"ZXZ":n.set(c*d,c*h,a*u,a*l);break;case"XZX":n.set(a*u,c*p,c*f,a*l);break;case"YXY":n.set(c*f,a*u,c*p,a*l);break;case"ZYZ":n.set(c*p,c*f,a*u,a*l);break;default:console.warn("THREE.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+s)}}function zn(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return n/4294967295;case Uint16Array:return n/65535;case Uint8Array:return n/255;case Int32Array:return Math.max(n/2147483647,-1);case Int16Array:return Math.max(n/32767,-1);case Int8Array:return Math.max(n/127,-1);default:throw new Error("Invalid component type.")}}function _t(n,e){switch(e.constructor){case Float32Array:return n;case Uint32Array:return Math.round(n*4294967295);case Uint16Array:return Math.round(n*65535);case Uint8Array:return Math.round(n*255);case Int32Array:return Math.round(n*2147483647);case Int16Array:return Math.round(n*32767);case Int8Array:return Math.round(n*127);default:throw new Error("Invalid component type.")}}const Ub={DEG2RAD:Bs,RAD2DEG:zo,generateUUID:Xn,clamp:ot,euclideanModulo:Xl,mapLinear:bb,inverseLerp:xb,lerp:Co,damp:Sb,pingpong:Mb,smoothstep:Tb,smootherstep:wb,randInt:Eb,randFloat:Ab,randFloatSpread:Cb,seededRandom:Pb,degToRad:Rb,radToDeg:Lb,isPowerOfTwo:Ib,ceilPowerOfTwo:Db,floorPowerOfTwo:kb,setQuaternionFromProperEuler:Nb,normalize:_t,denormalize:zn};class he{constructor(e=0,t=0){he.prototype.isVector2=!0,this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){const t=this.x,i=this.y,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6],this.y=s[1]*t+s[4]*i+s[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=ot(this.x,e.x,t.x),this.y=ot(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=ot(this.x,e,t),this.y=ot(this.y,e,t),this}clampLength(e,t){const i=this.length();return this.divideScalar(i||1).multiplyScalar(ot(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){const t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;const i=this.dot(e)/t;return Math.acos(ot(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){const t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){const i=Math.cos(t),s=Math.sin(t),o=this.x-e.x,r=this.y-e.y;return this.x=o*i-r*s+e.x,this.y=o*s+r*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}}class Ke{constructor(e,t,i,s,o,r,a,c,l){Ke.prototype.isMatrix3=!0,this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,s,o,r,a,c,l)}set(e,t,i,s,o,r,a,c,l){const u=this.elements;return u[0]=e,u[1]=s,u[2]=a,u[3]=t,u[4]=o,u[5]=c,u[6]=i,u[7]=r,u[8]=l,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){const t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){const t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){const i=e.elements,s=t.elements,o=this.elements,r=i[0],a=i[3],c=i[6],l=i[1],u=i[4],d=i[7],h=i[2],f=i[5],p=i[8],y=s[0],g=s[3],m=s[6],_=s[1],b=s[4],v=s[7],w=s[2],x=s[5],E=s[8];return o[0]=r*y+a*_+c*w,o[3]=r*g+a*b+c*x,o[6]=r*m+a*v+c*E,o[1]=l*y+u*_+d*w,o[4]=l*g+u*b+d*x,o[7]=l*m+u*v+d*E,o[2]=h*y+f*_+p*w,o[5]=h*g+f*b+p*x,o[8]=h*m+f*v+p*E,this}multiplyScalar(e){const t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){const e=this.elements,t=e[0],i=e[1],s=e[2],o=e[3],r=e[4],a=e[5],c=e[6],l=e[7],u=e[8];return t*r*u-t*a*l-i*o*u+i*a*c+s*o*l-s*r*c}invert(){const e=this.elements,t=e[0],i=e[1],s=e[2],o=e[3],r=e[4],a=e[5],c=e[6],l=e[7],u=e[8],d=u*r-a*l,h=a*c-u*o,f=l*o-r*c,p=t*d+i*h+s*f;if(p===0)return this.set(0,0,0,0,0,0,0,0,0);const y=1/p;return e[0]=d*y,e[1]=(s*l-u*i)*y,e[2]=(a*i-s*r)*y,e[3]=h*y,e[4]=(u*t-s*c)*y,e[5]=(s*o-a*t)*y,e[6]=f*y,e[7]=(i*c-l*t)*y,e[8]=(r*t-i*o)*y,this}transpose(){let e;const t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){const t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,s,o,r,a){const c=Math.cos(o),l=Math.sin(o);return this.set(i*c,i*l,-i*(c*r+l*a)+r+e,-s*l,s*c,-s*(-l*r+c*a)+a+t,0,0,1),this}scale(e,t){return this.premultiply(Oa.makeScale(e,t)),this}rotate(e){return this.premultiply(Oa.makeRotation(-e)),this}translate(e,t){return this.premultiply(Oa.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){const t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){const t=this.elements,i=e.elements;for(let s=0;s<9;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){const i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}}const Oa=new Ke;function Qf(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function fa(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function Bb(){const n=fa("canvas");return n.style.display="block",n}const oh={};function Qr(n){n in oh||(oh[n]=!0,console.warn(n))}function Ob(n,e,t){return new Promise(function(i,s){function o(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:s();break;case n.TIMEOUT_EXPIRED:setTimeout(o,t);break;default:i()}}setTimeout(o,t)})}function zb(n){const e=n.elements;e[2]=.5*e[2]+.5*e[3],e[6]=.5*e[6]+.5*e[7],e[10]=.5*e[10]+.5*e[11],e[14]=.5*e[14]+.5*e[15]}function Fb(n){const e=n.elements;e[11]===-1?(e[10]=-e[10]-1,e[14]=-e[14]):(e[10]=-e[10],e[14]=-e[14]+1)}const rh=new Ke().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),ah=new Ke().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Hb(){const n={enabled:!0,workingColorSpace:Xs,spaces:{},convert:function(s,o,r){return this.enabled===!1||o===r||!o||!r||(this.spaces[o].transfer===xt&&(s.r=ui(s.r),s.g=ui(s.g),s.b=ui(s.b)),this.spaces[o].primaries!==this.spaces[r].primaries&&(s.applyMatrix3(this.spaces[o].toXYZ),s.applyMatrix3(this.spaces[r].fromXYZ)),this.spaces[r].transfer===xt&&(s.r=Os(s.r),s.g=Os(s.g),s.b=Os(s.b))),s},fromWorkingColorSpace:function(s,o){return this.convert(s,this.workingColorSpace,o)},toWorkingColorSpace:function(s,o){return this.convert(s,o,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===Ti?ha:this.spaces[s].transfer},getLuminanceCoefficients:function(s,o=this.workingColorSpace){return s.fromArray(this.spaces[o].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,o,r){return s.copy(this.spaces[o].toXYZ).multiply(this.spaces[r].fromXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],i=[.3127,.329];return n.define({[Xs]:{primaries:e,whitePoint:i,transfer:ha,toXYZ:rh,fromXYZ:ah,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:Bt},outputColorSpaceConfig:{drawingBufferColorSpace:Bt}},[Bt]:{primaries:e,whitePoint:i,transfer:xt,toXYZ:rh,fromXYZ:ah,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:Bt}}}),n}const pt=Hb();function ui(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Os(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}let fs;class Gb{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let i;if(e instanceof HTMLCanvasElement)i=e;else{fs===void 0&&(fs=fa("canvas")),fs.width=e.width,fs.height=e.height;const s=fs.getContext("2d");e instanceof ImageData?s.putImageData(e,0,0):s.drawImage(e,0,0,e.width,e.height),i=fs}return i.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){const t=fa("canvas");t.width=e.width,t.height=e.height;const i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);const s=i.getImageData(0,0,e.width,e.height),o=s.data;for(let r=0;r<o.length;r++)o[r]=ui(o[r]/255)*255;return i.putImageData(s,0,0),t}else if(e.data){const t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(ui(t[i]/255)*255):t[i]=ui(t[i]);return{data:t,width:e.width,height:e.height}}else return console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}}let Vb=0;class ql{constructor(e=null){this.isSource=!0,Object.defineProperty(this,"id",{value:Vb++}),this.uuid=Xn(),this.data=e,this.dataReady=!0,this.version=0}set needsUpdate(e){e===!0&&this.version++}toJSON(e){const t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];const i={uuid:this.uuid,url:""},s=this.data;if(s!==null){let o;if(Array.isArray(s)){o=[];for(let r=0,a=s.length;r<a;r++)s[r].isDataTexture?o.push(za(s[r].image)):o.push(za(s[r]))}else o=za(s);i.url=o}return t||(e.images[this.uuid]=i),i}}function za(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?Gb.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(console.warn("THREE.Texture: Unable to serialize Texture."),{})}let Wb=0;class dn extends Ks{constructor(e=dn.DEFAULT_IMAGE,t=dn.DEFAULT_MAPPING,i=Ei,s=Ei,o=$n,r=Yi,a=Fn,c=di,l=dn.DEFAULT_ANISOTROPY,u=Ti){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Wb++}),this.uuid=Xn(),this.name="",this.source=new ql(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=s,this.magFilter=o,this.minFilter=r,this.anisotropy=l,this.format=a,this.internalFormat=null,this.type=c,this.offset=new he(0,0),this.repeat=new he(1,1),this.center=new he(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Ke,this.generateMipmaps=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.pmremVersion=0}get image(){return this.source.data}set image(e=null){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}toJSON(e){const t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];const i={metadata:{version:4.6,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==Ff)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case gn:e.x=e.x-Math.floor(e.x);break;case Ei:e.x=e.x<0?0:1;break;case Vc:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case gn:e.y=e.y-Math.floor(e.y);break;case Ei:e.y=e.y<0?0:1;break;case Vc:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}}dn.DEFAULT_IMAGE=null;dn.DEFAULT_MAPPING=Ff;dn.DEFAULT_ANISOTROPY=1;class Ot{constructor(e=0,t=0,i=0,s=1){Ot.prototype.isVector4=!0,this.x=e,this.y=t,this.z=i,this.w=s}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,s){return this.x=e,this.y=t,this.z=i,this.w=s,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){const t=this.x,i=this.y,s=this.z,o=this.w,r=e.elements;return this.x=r[0]*t+r[4]*i+r[8]*s+r[12]*o,this.y=r[1]*t+r[5]*i+r[9]*s+r[13]*o,this.z=r[2]*t+r[6]*i+r[10]*s+r[14]*o,this.w=r[3]*t+r[7]*i+r[11]*s+r[15]*o,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);const t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,s,o;const c=e.elements,l=c[0],u=c[4],d=c[8],h=c[1],f=c[5],p=c[9],y=c[2],g=c[6],m=c[10];if(Math.abs(u-h)<.01&&Math.abs(d-y)<.01&&Math.abs(p-g)<.01){if(Math.abs(u+h)<.1&&Math.abs(d+y)<.1&&Math.abs(p+g)<.1&&Math.abs(l+f+m-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;const b=(l+1)/2,v=(f+1)/2,w=(m+1)/2,x=(u+h)/4,E=(d+y)/4,A=(p+g)/4;return b>v&&b>w?b<.01?(i=0,s=.707106781,o=.707106781):(i=Math.sqrt(b),s=x/i,o=E/i):v>w?v<.01?(i=.707106781,s=0,o=.707106781):(s=Math.sqrt(v),i=x/s,o=A/s):w<.01?(i=.707106781,s=.707106781,o=0):(o=Math.sqrt(w),i=E/o,s=A/o),this.set(i,s,o,t),this}let _=Math.sqrt((g-p)*(g-p)+(d-y)*(d-y)+(h-u)*(h-u));return Math.abs(_)<.001&&(_=1),this.x=(g-p)/_,this.y=(d-y)/_,this.z=(h-u)/_,this.w=Math.acos((l+f+m-1)/2),this}setFromMatrixPosition(e){const t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=ot(this.x,e.x,t.x),this.y=ot(this.y,e.y,t.y),this.z=ot(this.z,e.z,t.z),this.w=ot(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=ot(this.x,e,t),this.y=ot(this.y,e,t),this.z=ot(this.z,e,t),this.w=ot(this.w,e,t),this}clampLength(e,t){const i=this.length();return this.divideScalar(i||1).multiplyScalar(ot(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}}class $b extends Ks{constructor(e=1,t=1,i={}){super(),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=1,this.scissor=new Ot(0,0,e,t),this.scissorTest=!1,this.viewport=new Ot(0,0,e,t);const s={width:e,height:t,depth:1};i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:$n,depthBuffer:!0,stencilBuffer:!1,resolveDepthBuffer:!0,resolveStencilBuffer:!0,depthTexture:null,samples:0,count:1},i);const o=new dn(s,i.mapping,i.wrapS,i.wrapT,i.magFilter,i.minFilter,i.format,i.type,i.anisotropy,i.colorSpace);o.flipY=!1,o.generateMipmaps=i.generateMipmaps,o.internalFormat=i.internalFormat,this.textures=[];const r=i.count;for(let a=0;a<r;a++)this.textures[a]=o.clone(),this.textures[a].isRenderTargetTexture=!0,this.textures[a].renderTarget=this;this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this._depthTexture=i.depthTexture,this.samples=i.samples}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&(this._depthTexture.renderTarget=null),e!==null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,i=1){if(this.width!==e||this.height!==t||this.depth!==i){this.width=e,this.height=t,this.depth=i;for(let s=0,o=this.textures.length;s<o;s++)this.textures[s].image.width=e,this.textures[s].image.height=t,this.textures[s].image.depth=i;this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,i=e.textures.length;t<i;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;const s=Object.assign({},e.textures[t].image);this.textures[t].source=new ql(s)}return this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,e.depthTexture!==null&&(this.depthTexture=e.depthTexture.clone()),this.samples=e.samples,this}dispose(){this.dispatchEvent({type:"dispose"})}}class ns extends $b{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}}class ep extends dn{constructor(e=null,t=1,i=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Hn,this.minFilter=Hn,this.wrapR=Ei,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}}class Zb extends dn{constructor(e=null,t=1,i=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:s},this.magFilter=Hn,this.minFilter=Hn,this.wrapR=Ei,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}class Zo{constructor(e=0,t=0,i=0,s=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=s}static slerpFlat(e,t,i,s,o,r,a){let c=i[s+0],l=i[s+1],u=i[s+2],d=i[s+3];const h=o[r+0],f=o[r+1],p=o[r+2],y=o[r+3];if(a===0){e[t+0]=c,e[t+1]=l,e[t+2]=u,e[t+3]=d;return}if(a===1){e[t+0]=h,e[t+1]=f,e[t+2]=p,e[t+3]=y;return}if(d!==y||c!==h||l!==f||u!==p){let g=1-a;const m=c*h+l*f+u*p+d*y,_=m>=0?1:-1,b=1-m*m;if(b>Number.EPSILON){const w=Math.sqrt(b),x=Math.atan2(w,m*_);g=Math.sin(g*x)/w,a=Math.sin(a*x)/w}const v=a*_;if(c=c*g+h*v,l=l*g+f*v,u=u*g+p*v,d=d*g+y*v,g===1-a){const w=1/Math.sqrt(c*c+l*l+u*u+d*d);c*=w,l*=w,u*=w,d*=w}}e[t]=c,e[t+1]=l,e[t+2]=u,e[t+3]=d}static multiplyQuaternionsFlat(e,t,i,s,o,r){const a=i[s],c=i[s+1],l=i[s+2],u=i[s+3],d=o[r],h=o[r+1],f=o[r+2],p=o[r+3];return e[t]=a*p+u*d+c*f-l*h,e[t+1]=c*p+u*h+l*d-a*f,e[t+2]=l*p+u*f+a*h-c*d,e[t+3]=u*p-a*d-c*h-l*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,s){return this._x=e,this._y=t,this._z=i,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){const i=e._x,s=e._y,o=e._z,r=e._order,a=Math.cos,c=Math.sin,l=a(i/2),u=a(s/2),d=a(o/2),h=c(i/2),f=c(s/2),p=c(o/2);switch(r){case"XYZ":this._x=h*u*d+l*f*p,this._y=l*f*d-h*u*p,this._z=l*u*p+h*f*d,this._w=l*u*d-h*f*p;break;case"YXZ":this._x=h*u*d+l*f*p,this._y=l*f*d-h*u*p,this._z=l*u*p-h*f*d,this._w=l*u*d+h*f*p;break;case"ZXY":this._x=h*u*d-l*f*p,this._y=l*f*d+h*u*p,this._z=l*u*p+h*f*d,this._w=l*u*d-h*f*p;break;case"ZYX":this._x=h*u*d-l*f*p,this._y=l*f*d+h*u*p,this._z=l*u*p-h*f*d,this._w=l*u*d+h*f*p;break;case"YZX":this._x=h*u*d+l*f*p,this._y=l*f*d+h*u*p,this._z=l*u*p-h*f*d,this._w=l*u*d-h*f*p;break;case"XZY":this._x=h*u*d-l*f*p,this._y=l*f*d-h*u*p,this._z=l*u*p+h*f*d,this._w=l*u*d+h*f*p;break;default:console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: "+r)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){const i=t/2,s=Math.sin(i);return this._x=e.x*s,this._y=e.y*s,this._z=e.z*s,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){const t=e.elements,i=t[0],s=t[4],o=t[8],r=t[1],a=t[5],c=t[9],l=t[2],u=t[6],d=t[10],h=i+a+d;if(h>0){const f=.5/Math.sqrt(h+1);this._w=.25/f,this._x=(u-c)*f,this._y=(o-l)*f,this._z=(r-s)*f}else if(i>a&&i>d){const f=2*Math.sqrt(1+i-a-d);this._w=(u-c)/f,this._x=.25*f,this._y=(s+r)/f,this._z=(o+l)/f}else if(a>d){const f=2*Math.sqrt(1+a-i-d);this._w=(o-l)/f,this._x=(s+r)/f,this._y=.25*f,this._z=(c+u)/f}else{const f=2*Math.sqrt(1+d-i-a);this._w=(r-s)/f,this._x=(o+l)/f,this._y=(c+u)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<Number.EPSILON?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(ot(this.dot(e),-1,1)))}rotateTowards(e,t){const i=this.angleTo(e);if(i===0)return this;const s=Math.min(1,t/i);return this.slerp(e,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){const i=e._x,s=e._y,o=e._z,r=e._w,a=t._x,c=t._y,l=t._z,u=t._w;return this._x=i*u+r*a+s*l-o*c,this._y=s*u+r*c+o*a-i*l,this._z=o*u+r*l+i*c-s*a,this._w=r*u-i*a-s*c-o*l,this._onChangeCallback(),this}slerp(e,t){if(t===0)return this;if(t===1)return this.copy(e);const i=this._x,s=this._y,o=this._z,r=this._w;let a=r*e._w+i*e._x+s*e._y+o*e._z;if(a<0?(this._w=-e._w,this._x=-e._x,this._y=-e._y,this._z=-e._z,a=-a):this.copy(e),a>=1)return this._w=r,this._x=i,this._y=s,this._z=o,this;const c=1-a*a;if(c<=Number.EPSILON){const f=1-t;return this._w=f*r+t*this._w,this._x=f*i+t*this._x,this._y=f*s+t*this._y,this._z=f*o+t*this._z,this.normalize(),this}const l=Math.sqrt(c),u=Math.atan2(l,a),d=Math.sin((1-t)*u)/l,h=Math.sin(t*u)/l;return this._w=r*d+this._w*h,this._x=i*d+this._x*h,this._y=s*d+this._y*h,this._z=o*d+this._z*h,this._onChangeCallback(),this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){const e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),i=Math.random(),s=Math.sqrt(1-i),o=Math.sqrt(i);return this.set(s*Math.sin(e),s*Math.cos(e),o*Math.sin(t),o*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}}class L{constructor(e=0,t=0,i=0){L.prototype.isVector3=!0,this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(ch.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(ch.setFromAxisAngle(e,t))}applyMatrix3(e){const t=this.x,i=this.y,s=this.z,o=e.elements;return this.x=o[0]*t+o[3]*i+o[6]*s,this.y=o[1]*t+o[4]*i+o[7]*s,this.z=o[2]*t+o[5]*i+o[8]*s,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){const t=this.x,i=this.y,s=this.z,o=e.elements,r=1/(o[3]*t+o[7]*i+o[11]*s+o[15]);return this.x=(o[0]*t+o[4]*i+o[8]*s+o[12])*r,this.y=(o[1]*t+o[5]*i+o[9]*s+o[13])*r,this.z=(o[2]*t+o[6]*i+o[10]*s+o[14])*r,this}applyQuaternion(e){const t=this.x,i=this.y,s=this.z,o=e.x,r=e.y,a=e.z,c=e.w,l=2*(r*s-a*i),u=2*(a*t-o*s),d=2*(o*i-r*t);return this.x=t+c*l+r*d-a*u,this.y=i+c*u+a*l-o*d,this.z=s+c*d+o*u-r*l,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){const t=this.x,i=this.y,s=this.z,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*s,this.y=o[1]*t+o[5]*i+o[9]*s,this.z=o[2]*t+o[6]*i+o[10]*s,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=ot(this.x,e.x,t.x),this.y=ot(this.y,e.y,t.y),this.z=ot(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=ot(this.x,e,t),this.y=ot(this.y,e,t),this.z=ot(this.z,e,t),this}clampLength(e,t){const i=this.length();return this.divideScalar(i||1).multiplyScalar(ot(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){const i=e.x,s=e.y,o=e.z,r=t.x,a=t.y,c=t.z;return this.x=s*c-o*a,this.y=o*r-i*c,this.z=i*a-s*r,this}projectOnVector(e){const t=e.lengthSq();if(t===0)return this.set(0,0,0);const i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return Fa.copy(this).projectOnVector(e),this.sub(Fa)}reflect(e){return this.sub(Fa.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){const t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;const i=this.dot(e)/t;return Math.acos(ot(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){const t=this.x-e.x,i=this.y-e.y,s=this.z-e.z;return t*t+i*i+s*s}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){const s=Math.sin(t)*e;return this.x=s*Math.sin(i),this.y=Math.cos(t)*e,this.z=s*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){const t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){const t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),s=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=s,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){const e=Math.random()*Math.PI*2,t=Math.random()*2-1,i=Math.sqrt(1-t*t);return this.x=i*Math.cos(e),this.y=t,this.z=i*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}}const Fa=new L,ch=new Zo;class Xo{constructor(e=new L(1/0,1/0,1/0),t=new L(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(kn.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(kn.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){const i=kn.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);const i=e.geometry;if(i!==void 0){const o=i.getAttribute("position");if(t===!0&&o!==void 0&&e.isInstancedMesh!==!0)for(let r=0,a=o.count;r<a;r++)e.isMesh===!0?e.getVertexPosition(r,kn):kn.fromBufferAttribute(o,r),kn.applyMatrix4(e.matrixWorld),this.expandByPoint(kn);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),hr.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),hr.copy(i.boundingBox)),hr.applyMatrix4(e.matrixWorld),this.union(hr)}const s=e.children;for(let o=0,r=s.length;o<r;o++)this.expandByObject(s[o],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,kn),kn.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(lo),dr.subVectors(this.max,lo),ps.subVectors(e.a,lo),ms.subVectors(e.b,lo),gs.subVectors(e.c,lo),vi.subVectors(ms,ps),yi.subVectors(gs,ms),zi.subVectors(ps,gs);let t=[0,-vi.z,vi.y,0,-yi.z,yi.y,0,-zi.z,zi.y,vi.z,0,-vi.x,yi.z,0,-yi.x,zi.z,0,-zi.x,-vi.y,vi.x,0,-yi.y,yi.x,0,-zi.y,zi.x,0];return!Ha(t,ps,ms,gs,dr)||(t=[1,0,0,0,1,0,0,0,1],!Ha(t,ps,ms,gs,dr))?!1:(fr.crossVectors(vi,yi),t=[fr.x,fr.y,fr.z],Ha(t,ps,ms,gs,dr))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,kn).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(kn).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Kn[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Kn[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Kn[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Kn[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Kn[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Kn[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Kn[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Kn[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Kn),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}}const Kn=[new L,new L,new L,new L,new L,new L,new L,new L],kn=new L,hr=new Xo,ps=new L,ms=new L,gs=new L,vi=new L,yi=new L,zi=new L,lo=new L,dr=new L,fr=new L,Fi=new L;function Ha(n,e,t,i,s){for(let o=0,r=n.length-3;o<=r;o+=3){Fi.fromArray(n,o);const a=s.x*Math.abs(Fi.x)+s.y*Math.abs(Fi.y)+s.z*Math.abs(Fi.z),c=e.dot(Fi),l=t.dot(Fi),u=i.dot(Fi);if(Math.max(-Math.max(c,l,u),Math.min(c,l,u))>a)return!1}return!0}const Xb=new Xo,uo=new L,Ga=new L;class Ma{constructor(e=new L,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){const i=this.center;t!==void 0?i.copy(t):Xb.setFromPoints(e).getCenter(i);let s=0;for(let o=0,r=e.length;o<r;o++)s=Math.max(s,i.distanceToSquared(e[o]));return this.radius=Math.sqrt(s),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){const t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){const i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;uo.subVectors(e,this.center);const t=uo.lengthSq();if(t>this.radius*this.radius){const i=Math.sqrt(t),s=(i-this.radius)*.5;this.center.addScaledVector(uo,s/i),this.radius+=s}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Ga.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(uo.copy(e.center).add(Ga)),this.expandByPoint(uo.copy(e.center).sub(Ga))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}}const Qn=new L,Va=new L,pr=new L,_i=new L,Wa=new L,mr=new L,$a=new L;class jl{constructor(e=new L,t=new L(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Qn)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);const i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){const t=Qn.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Qn.copy(this.origin).addScaledVector(this.direction,t),Qn.distanceToSquared(e))}distanceSqToSegment(e,t,i,s){Va.copy(e).add(t).multiplyScalar(.5),pr.copy(t).sub(e).normalize(),_i.copy(this.origin).sub(Va);const o=e.distanceTo(t)*.5,r=-this.direction.dot(pr),a=_i.dot(this.direction),c=-_i.dot(pr),l=_i.lengthSq(),u=Math.abs(1-r*r);let d,h,f,p;if(u>0)if(d=r*c-a,h=r*a-c,p=o*u,d>=0)if(h>=-p)if(h<=p){const y=1/u;d*=y,h*=y,f=d*(d+r*h+2*a)+h*(r*d+h+2*c)+l}else h=o,d=Math.max(0,-(r*h+a)),f=-d*d+h*(h+2*c)+l;else h=-o,d=Math.max(0,-(r*h+a)),f=-d*d+h*(h+2*c)+l;else h<=-p?(d=Math.max(0,-(-r*o+a)),h=d>0?-o:Math.min(Math.max(-o,-c),o),f=-d*d+h*(h+2*c)+l):h<=p?(d=0,h=Math.min(Math.max(-o,-c),o),f=h*(h+2*c)+l):(d=Math.max(0,-(r*o+a)),h=d>0?o:Math.min(Math.max(-o,-c),o),f=-d*d+h*(h+2*c)+l);else h=r>0?-o:o,d=Math.max(0,-(r*h+a)),f=-d*d+h*(h+2*c)+l;return i&&i.copy(this.origin).addScaledVector(this.direction,d),s&&s.copy(Va).addScaledVector(pr,h),f}intersectSphere(e,t){Qn.subVectors(e.center,this.origin);const i=Qn.dot(this.direction),s=Qn.dot(Qn)-i*i,o=e.radius*e.radius;if(s>o)return null;const r=Math.sqrt(o-s),a=i-r,c=i+r;return c<0?null:a<0?this.at(c,t):this.at(a,t)}intersectsSphere(e){return this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){const t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;const i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){const i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){const t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,s,o,r,a,c;const l=1/this.direction.x,u=1/this.direction.y,d=1/this.direction.z,h=this.origin;return l>=0?(i=(e.min.x-h.x)*l,s=(e.max.x-h.x)*l):(i=(e.max.x-h.x)*l,s=(e.min.x-h.x)*l),u>=0?(o=(e.min.y-h.y)*u,r=(e.max.y-h.y)*u):(o=(e.max.y-h.y)*u,r=(e.min.y-h.y)*u),i>r||o>s||((o>i||isNaN(i))&&(i=o),(r<s||isNaN(s))&&(s=r),d>=0?(a=(e.min.z-h.z)*d,c=(e.max.z-h.z)*d):(a=(e.max.z-h.z)*d,c=(e.min.z-h.z)*d),i>c||a>s)||((a>i||i!==i)&&(i=a),(c<s||s!==s)&&(s=c),s<0)?null:this.at(i>=0?i:s,t)}intersectsBox(e){return this.intersectBox(e,Qn)!==null}intersectTriangle(e,t,i,s,o){Wa.subVectors(t,e),mr.subVectors(i,e),$a.crossVectors(Wa,mr);let r=this.direction.dot($a),a;if(r>0){if(s)return null;a=1}else if(r<0)a=-1,r=-r;else return null;_i.subVectors(this.origin,e);const c=a*this.direction.dot(mr.crossVectors(_i,mr));if(c<0)return null;const l=a*this.direction.dot(Wa.cross(_i));if(l<0||c+l>r)return null;const u=-a*_i.dot($a);return u<0?null:this.at(u/r,o)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}}class Mt{constructor(e,t,i,s,o,r,a,c,l,u,d,h,f,p,y,g){Mt.prototype.isMatrix4=!0,this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,s,o,r,a,c,l,u,d,h,f,p,y,g)}set(e,t,i,s,o,r,a,c,l,u,d,h,f,p,y,g){const m=this.elements;return m[0]=e,m[4]=t,m[8]=i,m[12]=s,m[1]=o,m[5]=r,m[9]=a,m[13]=c,m[2]=l,m[6]=u,m[10]=d,m[14]=h,m[3]=f,m[7]=p,m[11]=y,m[15]=g,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new Mt().fromArray(this.elements)}copy(e){const t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){const t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){const t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){const t=this.elements,i=e.elements,s=1/vs.setFromMatrixColumn(e,0).length(),o=1/vs.setFromMatrixColumn(e,1).length(),r=1/vs.setFromMatrixColumn(e,2).length();return t[0]=i[0]*s,t[1]=i[1]*s,t[2]=i[2]*s,t[3]=0,t[4]=i[4]*o,t[5]=i[5]*o,t[6]=i[6]*o,t[7]=0,t[8]=i[8]*r,t[9]=i[9]*r,t[10]=i[10]*r,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){const t=this.elements,i=e.x,s=e.y,o=e.z,r=Math.cos(i),a=Math.sin(i),c=Math.cos(s),l=Math.sin(s),u=Math.cos(o),d=Math.sin(o);if(e.order==="XYZ"){const h=r*u,f=r*d,p=a*u,y=a*d;t[0]=c*u,t[4]=-c*d,t[8]=l,t[1]=f+p*l,t[5]=h-y*l,t[9]=-a*c,t[2]=y-h*l,t[6]=p+f*l,t[10]=r*c}else if(e.order==="YXZ"){const h=c*u,f=c*d,p=l*u,y=l*d;t[0]=h+y*a,t[4]=p*a-f,t[8]=r*l,t[1]=r*d,t[5]=r*u,t[9]=-a,t[2]=f*a-p,t[6]=y+h*a,t[10]=r*c}else if(e.order==="ZXY"){const h=c*u,f=c*d,p=l*u,y=l*d;t[0]=h-y*a,t[4]=-r*d,t[8]=p+f*a,t[1]=f+p*a,t[5]=r*u,t[9]=y-h*a,t[2]=-r*l,t[6]=a,t[10]=r*c}else if(e.order==="ZYX"){const h=r*u,f=r*d,p=a*u,y=a*d;t[0]=c*u,t[4]=p*l-f,t[8]=h*l+y,t[1]=c*d,t[5]=y*l+h,t[9]=f*l-p,t[2]=-l,t[6]=a*c,t[10]=r*c}else if(e.order==="YZX"){const h=r*c,f=r*l,p=a*c,y=a*l;t[0]=c*u,t[4]=y-h*d,t[8]=p*d+f,t[1]=d,t[5]=r*u,t[9]=-a*u,t[2]=-l*u,t[6]=f*d+p,t[10]=h-y*d}else if(e.order==="XZY"){const h=r*c,f=r*l,p=a*c,y=a*l;t[0]=c*u,t[4]=-d,t[8]=l*u,t[1]=h*d+y,t[5]=r*u,t[9]=f*d-p,t[2]=p*d-f,t[6]=a*u,t[10]=y*d+h}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(qb,e,jb)}lookAt(e,t,i){const s=this.elements;return bn.subVectors(e,t),bn.lengthSq()===0&&(bn.z=1),bn.normalize(),bi.crossVectors(i,bn),bi.lengthSq()===0&&(Math.abs(i.z)===1?bn.x+=1e-4:bn.z+=1e-4,bn.normalize(),bi.crossVectors(i,bn)),bi.normalize(),gr.crossVectors(bn,bi),s[0]=bi.x,s[4]=gr.x,s[8]=bn.x,s[1]=bi.y,s[5]=gr.y,s[9]=bn.y,s[2]=bi.z,s[6]=gr.z,s[10]=bn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){const i=e.elements,s=t.elements,o=this.elements,r=i[0],a=i[4],c=i[8],l=i[12],u=i[1],d=i[5],h=i[9],f=i[13],p=i[2],y=i[6],g=i[10],m=i[14],_=i[3],b=i[7],v=i[11],w=i[15],x=s[0],E=s[4],A=s[8],S=s[12],M=s[1],R=s[5],N=s[9],k=s[13],V=s[2],$=s[6],z=s[10],O=s[14],W=s[3],le=s[7],ae=s[11],ge=s[15];return o[0]=r*x+a*M+c*V+l*W,o[4]=r*E+a*R+c*$+l*le,o[8]=r*A+a*N+c*z+l*ae,o[12]=r*S+a*k+c*O+l*ge,o[1]=u*x+d*M+h*V+f*W,o[5]=u*E+d*R+h*$+f*le,o[9]=u*A+d*N+h*z+f*ae,o[13]=u*S+d*k+h*O+f*ge,o[2]=p*x+y*M+g*V+m*W,o[6]=p*E+y*R+g*$+m*le,o[10]=p*A+y*N+g*z+m*ae,o[14]=p*S+y*k+g*O+m*ge,o[3]=_*x+b*M+v*V+w*W,o[7]=_*E+b*R+v*$+w*le,o[11]=_*A+b*N+v*z+w*ae,o[15]=_*S+b*k+v*O+w*ge,this}multiplyScalar(e){const t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){const e=this.elements,t=e[0],i=e[4],s=e[8],o=e[12],r=e[1],a=e[5],c=e[9],l=e[13],u=e[2],d=e[6],h=e[10],f=e[14],p=e[3],y=e[7],g=e[11],m=e[15];return p*(+o*c*d-s*l*d-o*a*h+i*l*h+s*a*f-i*c*f)+y*(+t*c*f-t*l*h+o*r*h-s*r*f+s*l*u-o*c*u)+g*(+t*l*d-t*a*f-o*r*d+i*r*f+o*a*u-i*l*u)+m*(-s*a*u-t*c*d+t*a*h+s*r*d-i*r*h+i*c*u)}transpose(){const e=this.elements;let t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){const s=this.elements;return e.isVector3?(s[12]=e.x,s[13]=e.y,s[14]=e.z):(s[12]=e,s[13]=t,s[14]=i),this}invert(){const e=this.elements,t=e[0],i=e[1],s=e[2],o=e[3],r=e[4],a=e[5],c=e[6],l=e[7],u=e[8],d=e[9],h=e[10],f=e[11],p=e[12],y=e[13],g=e[14],m=e[15],_=d*g*l-y*h*l+y*c*f-a*g*f-d*c*m+a*h*m,b=p*h*l-u*g*l-p*c*f+r*g*f+u*c*m-r*h*m,v=u*y*l-p*d*l+p*a*f-r*y*f-u*a*m+r*d*m,w=p*d*c-u*y*c-p*a*h+r*y*h+u*a*g-r*d*g,x=t*_+i*b+s*v+o*w;if(x===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);const E=1/x;return e[0]=_*E,e[1]=(y*h*o-d*g*o-y*s*f+i*g*f+d*s*m-i*h*m)*E,e[2]=(a*g*o-y*c*o+y*s*l-i*g*l-a*s*m+i*c*m)*E,e[3]=(d*c*o-a*h*o-d*s*l+i*h*l+a*s*f-i*c*f)*E,e[4]=b*E,e[5]=(u*g*o-p*h*o+p*s*f-t*g*f-u*s*m+t*h*m)*E,e[6]=(p*c*o-r*g*o-p*s*l+t*g*l+r*s*m-t*c*m)*E,e[7]=(r*h*o-u*c*o+u*s*l-t*h*l-r*s*f+t*c*f)*E,e[8]=v*E,e[9]=(p*d*o-u*y*o-p*i*f+t*y*f+u*i*m-t*d*m)*E,e[10]=(r*y*o-p*a*o+p*i*l-t*y*l-r*i*m+t*a*m)*E,e[11]=(u*a*o-r*d*o-u*i*l+t*d*l+r*i*f-t*a*f)*E,e[12]=w*E,e[13]=(u*y*s-p*d*s+p*i*h-t*y*h-u*i*g+t*d*g)*E,e[14]=(p*a*s-r*y*s-p*i*c+t*y*c+r*i*g-t*a*g)*E,e[15]=(r*d*s-u*a*s+u*i*c-t*d*c-r*i*h+t*a*h)*E,this}scale(e){const t=this.elements,i=e.x,s=e.y,o=e.z;return t[0]*=i,t[4]*=s,t[8]*=o,t[1]*=i,t[5]*=s,t[9]*=o,t[2]*=i,t[6]*=s,t[10]*=o,t[3]*=i,t[7]*=s,t[11]*=o,this}getMaxScaleOnAxis(){const e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],s=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,s))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){const t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){const t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){const t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){const i=Math.cos(t),s=Math.sin(t),o=1-i,r=e.x,a=e.y,c=e.z,l=o*r,u=o*a;return this.set(l*r+i,l*a-s*c,l*c+s*a,0,l*a+s*c,u*a+i,u*c-s*r,0,l*c-s*a,u*c+s*r,o*c*c+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,s,o,r){return this.set(1,i,o,0,e,1,r,0,t,s,1,0,0,0,0,1),this}compose(e,t,i){const s=this.elements,o=t._x,r=t._y,a=t._z,c=t._w,l=o+o,u=r+r,d=a+a,h=o*l,f=o*u,p=o*d,y=r*u,g=r*d,m=a*d,_=c*l,b=c*u,v=c*d,w=i.x,x=i.y,E=i.z;return s[0]=(1-(y+m))*w,s[1]=(f+v)*w,s[2]=(p-b)*w,s[3]=0,s[4]=(f-v)*x,s[5]=(1-(h+m))*x,s[6]=(g+_)*x,s[7]=0,s[8]=(p+b)*E,s[9]=(g-_)*E,s[10]=(1-(h+y))*E,s[11]=0,s[12]=e.x,s[13]=e.y,s[14]=e.z,s[15]=1,this}decompose(e,t,i){const s=this.elements;let o=vs.set(s[0],s[1],s[2]).length();const r=vs.set(s[4],s[5],s[6]).length(),a=vs.set(s[8],s[9],s[10]).length();this.determinant()<0&&(o=-o),e.x=s[12],e.y=s[13],e.z=s[14],Nn.copy(this);const l=1/o,u=1/r,d=1/a;return Nn.elements[0]*=l,Nn.elements[1]*=l,Nn.elements[2]*=l,Nn.elements[4]*=u,Nn.elements[5]*=u,Nn.elements[6]*=u,Nn.elements[8]*=d,Nn.elements[9]*=d,Nn.elements[10]*=d,t.setFromRotationMatrix(Nn),i.x=o,i.y=r,i.z=a,this}makePerspective(e,t,i,s,o,r,a=ci){const c=this.elements,l=2*o/(t-e),u=2*o/(i-s),d=(t+e)/(t-e),h=(i+s)/(i-s);let f,p;if(a===ci)f=-(r+o)/(r-o),p=-2*r*o/(r-o);else if(a===da)f=-r/(r-o),p=-r*o/(r-o);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+a);return c[0]=l,c[4]=0,c[8]=d,c[12]=0,c[1]=0,c[5]=u,c[9]=h,c[13]=0,c[2]=0,c[6]=0,c[10]=f,c[14]=p,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,i,s,o,r,a=ci){const c=this.elements,l=1/(t-e),u=1/(i-s),d=1/(r-o),h=(t+e)*l,f=(i+s)*u;let p,y;if(a===ci)p=(r+o)*d,y=-2*d;else if(a===da)p=o*d,y=-1*d;else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+a);return c[0]=2*l,c[4]=0,c[8]=0,c[12]=-h,c[1]=0,c[5]=2*u,c[9]=0,c[13]=-f,c[2]=0,c[6]=0,c[10]=y,c[14]=-p,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){const t=this.elements,i=e.elements;for(let s=0;s<16;s++)if(t[s]!==i[s])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){const i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}}const vs=new L,Nn=new Mt,qb=new L(0,0,0),jb=new L(1,1,1),bi=new L,gr=new L,bn=new L,lh=new Mt,uh=new Zo;class Yn{constructor(e=0,t=0,i=0,s=Yn.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=s}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,s=this._order){return this._x=e,this._y=t,this._z=i,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){const s=e.elements,o=s[0],r=s[4],a=s[8],c=s[1],l=s[5],u=s[9],d=s[2],h=s[6],f=s[10];switch(t){case"XYZ":this._y=Math.asin(ot(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,f),this._z=Math.atan2(-r,o)):(this._x=Math.atan2(h,l),this._z=0);break;case"YXZ":this._x=Math.asin(-ot(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(a,f),this._z=Math.atan2(c,l)):(this._y=Math.atan2(-d,o),this._z=0);break;case"ZXY":this._x=Math.asin(ot(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(-d,f),this._z=Math.atan2(-r,l)):(this._y=0,this._z=Math.atan2(c,o));break;case"ZYX":this._y=Math.asin(-ot(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(h,f),this._z=Math.atan2(c,o)):(this._x=0,this._z=Math.atan2(-r,l));break;case"YZX":this._z=Math.asin(ot(c,-1,1)),Math.abs(c)<.9999999?(this._x=Math.atan2(-u,l),this._y=Math.atan2(-d,o)):(this._x=0,this._y=Math.atan2(a,f));break;case"XZY":this._z=Math.asin(-ot(r,-1,1)),Math.abs(r)<.9999999?(this._x=Math.atan2(h,l),this._y=Math.atan2(a,o)):(this._x=Math.atan2(-u,f),this._y=0);break;default:console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return lh.makeRotationFromQuaternion(e),this.setFromRotationMatrix(lh,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return uh.setFromEuler(this),this.setFromQuaternion(uh,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}}Yn.DEFAULT_ORDER="XYZ";class Yl{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}}let Yb=0;const hh=new L,ys=new Zo,ei=new Mt,vr=new L,ho=new L,Jb=new L,Kb=new Zo,dh=new L(1,0,0),fh=new L(0,1,0),ph=new L(0,0,1),mh={type:"added"},Qb={type:"removed"},_s={type:"childadded",child:null},Za={type:"childremoved",child:null};class Vt extends Ks{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Yb++}),this.uuid=Xn(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=Vt.DEFAULT_UP.clone();const e=new L,t=new Yn,i=new Zo,s=new L(1,1,1);function o(){i.setFromEuler(t,!1)}function r(){t.setFromQuaternion(i,void 0,!1)}t._onChange(o),i._onChange(r),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new Mt},normalMatrix:{value:new Ke}}),this.matrix=new Mt,this.matrixWorld=new Mt,this.matrixAutoUpdate=Vt.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=Vt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Yl,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.userData={}}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return ys.setFromAxisAngle(e,t),this.quaternion.multiply(ys),this}rotateOnWorldAxis(e,t){return ys.setFromAxisAngle(e,t),this.quaternion.premultiply(ys),this}rotateX(e){return this.rotateOnAxis(dh,e)}rotateY(e){return this.rotateOnAxis(fh,e)}rotateZ(e){return this.rotateOnAxis(ph,e)}translateOnAxis(e,t){return hh.copy(e).applyQuaternion(this.quaternion),this.position.add(hh.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(dh,e)}translateY(e){return this.translateOnAxis(fh,e)}translateZ(e){return this.translateOnAxis(ph,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(ei.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?vr.copy(e):vr.set(e,t,i);const s=this.parent;this.updateWorldMatrix(!0,!1),ho.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ei.lookAt(ho,vr,this.up):ei.lookAt(vr,ho,this.up),this.quaternion.setFromRotationMatrix(ei),s&&(ei.extractRotation(s.matrixWorld),ys.setFromRotationMatrix(ei),this.quaternion.premultiply(ys.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(console.error("THREE.Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(mh),_s.child=e,this.dispatchEvent(_s),_s.child=null):console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}const t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Qb),Za.child=e,this.dispatchEvent(Za),Za.child=null),this}removeFromParent(){const e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),ei.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),ei.multiply(e.parent.matrixWorld)),e.applyMatrix4(ei),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(mh),_s.child=e,this.dispatchEvent(_s),_s.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,s=this.children.length;i<s;i++){const r=this.children[i].getObjectByProperty(e,t);if(r!==void 0)return r}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);const s=this.children;for(let o=0,r=s.length;o<r;o++)s[o].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ho,e,Jb),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ho,Kb,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);const t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}traverse(e){e(this);const t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);const t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].traverseVisible(e)}traverseAncestors(e){const t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale),this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);const t=this.children;for(let i=0,s=t.length;i<s;i++)t[i].updateMatrixWorld(e)}updateWorldMatrix(e,t){const i=this.parent;if(e===!0&&i!==null&&i.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),t===!0){const s=this.children;for(let o=0,r=s.length;o<r;o++)s[o].updateWorldMatrix(!1,!0)}}toJSON(e){const t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.6,type:"Object",generator:"Object3D.toJSON"});const s={};s.uuid=this.uuid,s.type=this.type,this.name!==""&&(s.name=this.name),this.castShadow===!0&&(s.castShadow=!0),this.receiveShadow===!0&&(s.receiveShadow=!0),this.visible===!1&&(s.visible=!1),this.frustumCulled===!1&&(s.frustumCulled=!1),this.renderOrder!==0&&(s.renderOrder=this.renderOrder),Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.matrixAutoUpdate===!1&&(s.matrixAutoUpdate=!1),this.isInstancedMesh&&(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.visibility=this._visibility,s.active=this._active,s.bounds=this._bounds.map(a=>({boxInitialized:a.boxInitialized,boxMin:a.box.min.toArray(),boxMax:a.box.max.toArray(),sphereInitialized:a.sphereInitialized,sphereRadius:a.sphere.radius,sphereCenter:a.sphere.center.toArray()})),s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.geometryCount=this._geometryCount,s.matricesTexture=this._matricesTexture.toJSON(e),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(s.boundingSphere={center:s.boundingSphere.center.toArray(),radius:s.boundingSphere.radius}),this.boundingBox!==null&&(s.boundingBox={min:s.boundingBox.min.toArray(),max:s.boundingBox.max.toArray()}));function o(a,c){return a[c.uuid]===void 0&&(a[c.uuid]=c.toJSON(e)),c.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=o(e.geometries,this.geometry);const a=this.geometry.parameters;if(a!==void 0&&a.shapes!==void 0){const c=a.shapes;if(Array.isArray(c))for(let l=0,u=c.length;l<u;l++){const d=c[l];o(e.shapes,d)}else o(e.shapes,c)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(o(e.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){const a=[];for(let c=0,l=this.material.length;c<l;c++)a.push(o(e.materials,this.material[c]));s.material=a}else s.material=o(e.materials,this.material);if(this.children.length>0){s.children=[];for(let a=0;a<this.children.length;a++)s.children.push(this.children[a].toJSON(e).object)}if(this.animations.length>0){s.animations=[];for(let a=0;a<this.animations.length;a++){const c=this.animations[a];s.animations.push(o(e.animations,c))}}if(t){const a=r(e.geometries),c=r(e.materials),l=r(e.textures),u=r(e.images),d=r(e.shapes),h=r(e.skeletons),f=r(e.animations),p=r(e.nodes);a.length>0&&(i.geometries=a),c.length>0&&(i.materials=c),l.length>0&&(i.textures=l),u.length>0&&(i.images=u),d.length>0&&(i.shapes=d),h.length>0&&(i.skeletons=h),f.length>0&&(i.animations=f),p.length>0&&(i.nodes=p)}return i.object=s,i;function r(a){const c=[];for(const l in a){const u=a[l];delete u.metadata,c.push(u)}return c}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){const s=e.children[i];this.add(s.clone())}return this}}Vt.DEFAULT_UP=new L(0,1,0);Vt.DEFAULT_MATRIX_AUTO_UPDATE=!0;Vt.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;const Un=new L,ti=new L,Xa=new L,ni=new L,bs=new L,xs=new L,gh=new L,qa=new L,ja=new L,Ya=new L,Ja=new Ot,Ka=new Ot,Qa=new Ot;class Tn{constructor(e=new L,t=new L,i=new L){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,s){s.subVectors(i,t),Un.subVectors(e,t),s.cross(Un);const o=s.lengthSq();return o>0?s.multiplyScalar(1/Math.sqrt(o)):s.set(0,0,0)}static getBarycoord(e,t,i,s,o){Un.subVectors(s,t),ti.subVectors(i,t),Xa.subVectors(e,t);const r=Un.dot(Un),a=Un.dot(ti),c=Un.dot(Xa),l=ti.dot(ti),u=ti.dot(Xa),d=r*l-a*a;if(d===0)return o.set(0,0,0),null;const h=1/d,f=(l*c-a*u)*h,p=(r*u-a*c)*h;return o.set(1-f-p,p,f)}static containsPoint(e,t,i,s){return this.getBarycoord(e,t,i,s,ni)===null?!1:ni.x>=0&&ni.y>=0&&ni.x+ni.y<=1}static getInterpolation(e,t,i,s,o,r,a,c){return this.getBarycoord(e,t,i,s,ni)===null?(c.x=0,c.y=0,"z"in c&&(c.z=0),"w"in c&&(c.w=0),null):(c.setScalar(0),c.addScaledVector(o,ni.x),c.addScaledVector(r,ni.y),c.addScaledVector(a,ni.z),c)}static getInterpolatedAttribute(e,t,i,s,o,r){return Ja.setScalar(0),Ka.setScalar(0),Qa.setScalar(0),Ja.fromBufferAttribute(e,t),Ka.fromBufferAttribute(e,i),Qa.fromBufferAttribute(e,s),r.setScalar(0),r.addScaledVector(Ja,o.x),r.addScaledVector(Ka,o.y),r.addScaledVector(Qa,o.z),r}static isFrontFacing(e,t,i,s){return Un.subVectors(i,t),ti.subVectors(e,t),Un.cross(ti).dot(s)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,s){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[s]),this}setFromAttributeAndIndices(e,t,i,s){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,s),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return Un.subVectors(this.c,this.b),ti.subVectors(this.a,this.b),Un.cross(ti).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return Tn.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return Tn.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,i,s,o){return Tn.getInterpolation(e,this.a,this.b,this.c,t,i,s,o)}containsPoint(e){return Tn.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return Tn.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){const i=this.a,s=this.b,o=this.c;let r,a;bs.subVectors(s,i),xs.subVectors(o,i),qa.subVectors(e,i);const c=bs.dot(qa),l=xs.dot(qa);if(c<=0&&l<=0)return t.copy(i);ja.subVectors(e,s);const u=bs.dot(ja),d=xs.dot(ja);if(u>=0&&d<=u)return t.copy(s);const h=c*d-u*l;if(h<=0&&c>=0&&u<=0)return r=c/(c-u),t.copy(i).addScaledVector(bs,r);Ya.subVectors(e,o);const f=bs.dot(Ya),p=xs.dot(Ya);if(p>=0&&f<=p)return t.copy(o);const y=f*l-c*p;if(y<=0&&l>=0&&p<=0)return a=l/(l-p),t.copy(i).addScaledVector(xs,a);const g=u*p-f*d;if(g<=0&&d-u>=0&&f-p>=0)return gh.subVectors(o,s),a=(d-u)/(d-u+(f-p)),t.copy(s).addScaledVector(gh,a);const m=1/(g+y+h);return r=y*m,a=h*m,t.copy(i).addScaledVector(bs,r).addScaledVector(xs,a)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}}const tp={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},xi={h:0,s:0,l:0},yr={h:0,s:0,l:0};function ec(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}class Ze{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){const s=e;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=Bt){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,pt.toWorkingColorSpace(this,t),this}setRGB(e,t,i,s=pt.workingColorSpace){return this.r=e,this.g=t,this.b=i,pt.toWorkingColorSpace(this,s),this}setHSL(e,t,i,s=pt.workingColorSpace){if(e=Xl(e,1),t=ot(t,0,1),i=ot(i,0,1),t===0)this.r=this.g=this.b=i;else{const o=i<=.5?i*(1+t):i+t-i*t,r=2*i-o;this.r=ec(r,o,e+1/3),this.g=ec(r,o,e),this.b=ec(r,o,e-1/3)}return pt.toWorkingColorSpace(this,s),this}setStyle(e,t=Bt){function i(o){o!==void 0&&parseFloat(o)<1&&console.warn("THREE.Color: Alpha component of "+e+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(e)){let o;const r=s[1],a=s[2];switch(r){case"rgb":case"rgba":if(o=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(o[4]),this.setRGB(Math.min(255,parseInt(o[1],10))/255,Math.min(255,parseInt(o[2],10))/255,Math.min(255,parseInt(o[3],10))/255,t);if(o=/^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(o[4]),this.setRGB(Math.min(100,parseInt(o[1],10))/100,Math.min(100,parseInt(o[2],10))/100,Math.min(100,parseInt(o[3],10))/100,t);break;case"hsl":case"hsla":if(o=/^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(a))return i(o[4]),this.setHSL(parseFloat(o[1])/360,parseFloat(o[2])/100,parseFloat(o[3])/100,t);break;default:console.warn("THREE.Color: Unknown color model "+e)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(e)){const o=s[1],r=o.length;if(r===3)return this.setRGB(parseInt(o.charAt(0),16)/15,parseInt(o.charAt(1),16)/15,parseInt(o.charAt(2),16)/15,t);if(r===6)return this.setHex(parseInt(o,16),t);console.warn("THREE.Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=Bt){const i=tp[e.toLowerCase()];return i!==void 0?this.setHex(i,t):console.warn("THREE.Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=ui(e.r),this.g=ui(e.g),this.b=ui(e.b),this}copyLinearToSRGB(e){return this.r=Os(e.r),this.g=Os(e.g),this.b=Os(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=Bt){return pt.fromWorkingColorSpace(nn.copy(this),e),Math.round(ot(nn.r*255,0,255))*65536+Math.round(ot(nn.g*255,0,255))*256+Math.round(ot(nn.b*255,0,255))}getHexString(e=Bt){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=pt.workingColorSpace){pt.fromWorkingColorSpace(nn.copy(this),t);const i=nn.r,s=nn.g,o=nn.b,r=Math.max(i,s,o),a=Math.min(i,s,o);let c,l;const u=(a+r)/2;if(a===r)c=0,l=0;else{const d=r-a;switch(l=u<=.5?d/(r+a):d/(2-r-a),r){case i:c=(s-o)/d+(s<o?6:0);break;case s:c=(o-i)/d+2;break;case o:c=(i-s)/d+4;break}c/=6}return e.h=c,e.s=l,e.l=u,e}getRGB(e,t=pt.workingColorSpace){return pt.fromWorkingColorSpace(nn.copy(this),t),e.r=nn.r,e.g=nn.g,e.b=nn.b,e}getStyle(e=Bt){pt.fromWorkingColorSpace(nn.copy(this),e);const t=nn.r,i=nn.g,s=nn.b;return e!==Bt?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(s*255)})`}offsetHSL(e,t,i){return this.getHSL(xi),this.setHSL(xi.h+e,xi.s+t,xi.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(xi),e.getHSL(yr);const i=Co(xi.h,yr.h,t),s=Co(xi.s,yr.s,t),o=Co(xi.l,yr.l,t);return this.setHSL(i,s,o),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){const t=this.r,i=this.g,s=this.b,o=e.elements;return this.r=o[0]*t+o[3]*i+o[6]*s,this.g=o[1]*t+o[4]*i+o[7]*s,this.b=o[2]*t+o[5]*i+o[8]*s,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}}const nn=new Ze;Ze.NAMES=tp;let ex=0;class os extends Ks{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:ex++}),this.uuid=Xn(),this.name="",this.type="Material",this.blending=Us,this.side=ki,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Ic,this.blendDst=Dc,this.blendEquation=qi,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Ze(0,0,0),this.blendAlpha=0,this.depthFunc=Ws,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=nh,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=ds,this.stencilZFail=ds,this.stencilZPass=ds,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(const t in e){const i=e[t];if(i===void 0){console.warn(`THREE.Material: parameter '${t}' has value of undefined.`);continue}const s=this[t];if(s===void 0){console.warn(`THREE.Material: '${t}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(i):s&&s.isVector3&&i&&i.isVector3?s.copy(i):this[t]=i}}toJSON(e){const t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});const i={metadata:{version:4.6,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,this.name!==""&&(i.name=this.name),this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&this.emissiveIntensity!==1&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessRange!==void 0&&(i.iridescenceThicknessRange=this.iridescenceThicknessRange),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&this.attenuationDistance!==1/0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.shadowSide!==null&&(i.shadowSide=this.shadowSide),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),this.blending!==Us&&(i.blending=this.blending),this.side!==ki&&(i.side=this.side),this.vertexColors===!0&&(i.vertexColors=!0),this.opacity<1&&(i.opacity=this.opacity),this.transparent===!0&&(i.transparent=!0),this.blendSrc!==Ic&&(i.blendSrc=this.blendSrc),this.blendDst!==Dc&&(i.blendDst=this.blendDst),this.blendEquation!==qi&&(i.blendEquation=this.blendEquation),this.blendSrcAlpha!==null&&(i.blendSrcAlpha=this.blendSrcAlpha),this.blendDstAlpha!==null&&(i.blendDstAlpha=this.blendDstAlpha),this.blendEquationAlpha!==null&&(i.blendEquationAlpha=this.blendEquationAlpha),this.blendColor&&this.blendColor.isColor&&(i.blendColor=this.blendColor.getHex()),this.blendAlpha!==0&&(i.blendAlpha=this.blendAlpha),this.depthFunc!==Ws&&(i.depthFunc=this.depthFunc),this.depthTest===!1&&(i.depthTest=this.depthTest),this.depthWrite===!1&&(i.depthWrite=this.depthWrite),this.colorWrite===!1&&(i.colorWrite=this.colorWrite),this.stencilWriteMask!==255&&(i.stencilWriteMask=this.stencilWriteMask),this.stencilFunc!==nh&&(i.stencilFunc=this.stencilFunc),this.stencilRef!==0&&(i.stencilRef=this.stencilRef),this.stencilFuncMask!==255&&(i.stencilFuncMask=this.stencilFuncMask),this.stencilFail!==ds&&(i.stencilFail=this.stencilFail),this.stencilZFail!==ds&&(i.stencilZFail=this.stencilZFail),this.stencilZPass!==ds&&(i.stencilZPass=this.stencilZPass),this.stencilWrite===!0&&(i.stencilWrite=this.stencilWrite),this.rotation!==void 0&&this.rotation!==0&&(i.rotation=this.rotation),this.polygonOffset===!0&&(i.polygonOffset=!0),this.polygonOffsetFactor!==0&&(i.polygonOffsetFactor=this.polygonOffsetFactor),this.polygonOffsetUnits!==0&&(i.polygonOffsetUnits=this.polygonOffsetUnits),this.linewidth!==void 0&&this.linewidth!==1&&(i.linewidth=this.linewidth),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.dithering===!0&&(i.dithering=!0),this.alphaTest>0&&(i.alphaTest=this.alphaTest),this.alphaHash===!0&&(i.alphaHash=!0),this.alphaToCoverage===!0&&(i.alphaToCoverage=!0),this.premultipliedAlpha===!0&&(i.premultipliedAlpha=!0),this.forceSinglePass===!0&&(i.forceSinglePass=!0),this.wireframe===!0&&(i.wireframe=!0),this.wireframeLinewidth>1&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!=="round"&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!=="round"&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading===!0&&(i.flatShading=!0),this.visible===!1&&(i.visible=!1),this.toneMapped===!1&&(i.toneMapped=!1),this.fog===!1&&(i.fog=!1),Object.keys(this.userData).length>0&&(i.userData=this.userData);function s(o){const r=[];for(const a in o){const c=o[a];delete c.metadata,r.push(c)}return r}if(t){const o=s(e.textures),r=s(e.images);o.length>0&&(i.textures=o),r.length>0&&(i.images=r)}return i}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;const t=e.clippingPlanes;let i=null;if(t!==null){const s=t.length;i=new Array(s);for(let o=0;o!==s;++o)i[o]=t[o].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}onBuild(){console.warn("Material: onBuild() has been removed.")}}class ht extends os{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Ze(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Yn,this.combine=Of,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}}const Gt=new L,_r=new he;let tx=0;class vn{constructor(e,t,i=!1){if(Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:tx++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=gl,this.updateRanges=[],this.gpuType=ai,this.version=0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let s=0,o=this.itemSize;s<o;s++)this.array[e+s]=t.array[i+s];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)_r.fromBufferAttribute(this,t),_r.applyMatrix3(e),this.setXY(t,_r.x,_r.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.applyMatrix3(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.applyMatrix4(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.applyNormalMatrix(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)Gt.fromBufferAttribute(this,t),Gt.transformDirection(e),this.setXYZ(t,Gt.x,Gt.y,Gt.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=zn(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=_t(i,this.array)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=zn(t,this.array)),t}setX(e,t){return this.normalized&&(t=_t(t,this.array)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=zn(t,this.array)),t}setY(e,t){return this.normalized&&(t=_t(t,this.array)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=zn(t,this.array)),t}setZ(e,t){return this.normalized&&(t=_t(t,this.array)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=zn(t,this.array)),t}setW(e,t){return this.normalized&&(t=_t(t,this.array)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=_t(t,this.array),i=_t(i,this.array)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,s){return e*=this.itemSize,this.normalized&&(t=_t(t,this.array),i=_t(i,this.array),s=_t(s,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this}setXYZW(e,t,i,s,o){return e*=this.itemSize,this.normalized&&(t=_t(t,this.array),i=_t(i,this.array),s=_t(s,this.array),o=_t(o,this.array)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=s,this.array[e+3]=o,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){const e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return this.name!==""&&(e.name=this.name),this.usage!==gl&&(e.usage=this.usage),e}}class np extends vn{constructor(e,t,i){super(new Uint16Array(e),t,i)}}class ip extends vn{constructor(e,t,i){super(new Uint32Array(e),t,i)}}class tt extends vn{constructor(e,t,i){super(new Float32Array(e),t,i)}}let nx=0;const En=new Mt,tc=new Vt,Ss=new L,xn=new Xo,fo=new Xo,Yt=new L;class At extends Ks{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:nx++}),this.uuid=Xn(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={}}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(Qf(e)?ip:np)(e,1):this.index=e,this}setIndirect(e){return this.indirect=e,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){const t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);const i=this.attributes.normal;if(i!==void 0){const o=new Ke().getNormalMatrix(e);i.applyNormalMatrix(o),i.needsUpdate=!0}const s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(e),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}applyQuaternion(e){return En.makeRotationFromQuaternion(e),this.applyMatrix4(En),this}rotateX(e){return En.makeRotationX(e),this.applyMatrix4(En),this}rotateY(e){return En.makeRotationY(e),this.applyMatrix4(En),this}rotateZ(e){return En.makeRotationZ(e),this.applyMatrix4(En),this}translate(e,t,i){return En.makeTranslation(e,t,i),this.applyMatrix4(En),this}scale(e,t,i){return En.makeScale(e,t,i),this.applyMatrix4(En),this}lookAt(e){return tc.lookAt(e),tc.updateMatrix(),this.applyMatrix4(tc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(Ss).negate(),this.translate(Ss.x,Ss.y,Ss.z),this}setFromPoints(e){const t=this.getAttribute("position");if(t===void 0){const i=[];for(let s=0,o=e.length;s<o;s++){const r=e[s];i.push(r.x,r.y,r.z||0)}this.setAttribute("position",new tt(i,3))}else{const i=Math.min(e.length,t.count);for(let s=0;s<i;s++){const o=e[s];t.setXYZ(s,o.x,o.y,o.z||0)}e.length>t.count&&console.warn("THREE.BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Xo);const e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new L(-1/0,-1/0,-1/0),new L(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,s=t.length;i<s;i++){const o=t[i];xn.setFromBufferAttribute(o),this.morphTargetsRelative?(Yt.addVectors(this.boundingBox.min,xn.min),this.boundingBox.expandByPoint(Yt),Yt.addVectors(this.boundingBox.max,xn.max),this.boundingBox.expandByPoint(Yt)):(this.boundingBox.expandByPoint(xn.min),this.boundingBox.expandByPoint(xn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Ma);const e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new L,1/0);return}if(e){const i=this.boundingSphere.center;if(xn.setFromBufferAttribute(e),t)for(let o=0,r=t.length;o<r;o++){const a=t[o];fo.setFromBufferAttribute(a),this.morphTargetsRelative?(Yt.addVectors(xn.min,fo.min),xn.expandByPoint(Yt),Yt.addVectors(xn.max,fo.max),xn.expandByPoint(Yt)):(xn.expandByPoint(fo.min),xn.expandByPoint(fo.max))}xn.getCenter(i);let s=0;for(let o=0,r=e.count;o<r;o++)Yt.fromBufferAttribute(e,o),s=Math.max(s,i.distanceToSquared(Yt));if(t)for(let o=0,r=t.length;o<r;o++){const a=t[o],c=this.morphTargetsRelative;for(let l=0,u=a.count;l<u;l++)Yt.fromBufferAttribute(a,l),c&&(Ss.fromBufferAttribute(e,l),Yt.add(Ss)),s=Math.max(s,i.distanceToSquared(Yt))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){const e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}const i=t.position,s=t.normal,o=t.uv;this.hasAttribute("tangent")===!1&&this.setAttribute("tangent",new vn(new Float32Array(4*i.count),4));const r=this.getAttribute("tangent"),a=[],c=[];for(let A=0;A<i.count;A++)a[A]=new L,c[A]=new L;const l=new L,u=new L,d=new L,h=new he,f=new he,p=new he,y=new L,g=new L;function m(A,S,M){l.fromBufferAttribute(i,A),u.fromBufferAttribute(i,S),d.fromBufferAttribute(i,M),h.fromBufferAttribute(o,A),f.fromBufferAttribute(o,S),p.fromBufferAttribute(o,M),u.sub(l),d.sub(l),f.sub(h),p.sub(h);const R=1/(f.x*p.y-p.x*f.y);isFinite(R)&&(y.copy(u).multiplyScalar(p.y).addScaledVector(d,-f.y).multiplyScalar(R),g.copy(d).multiplyScalar(f.x).addScaledVector(u,-p.x).multiplyScalar(R),a[A].add(y),a[S].add(y),a[M].add(y),c[A].add(g),c[S].add(g),c[M].add(g))}let _=this.groups;_.length===0&&(_=[{start:0,count:e.count}]);for(let A=0,S=_.length;A<S;++A){const M=_[A],R=M.start,N=M.count;for(let k=R,V=R+N;k<V;k+=3)m(e.getX(k+0),e.getX(k+1),e.getX(k+2))}const b=new L,v=new L,w=new L,x=new L;function E(A){w.fromBufferAttribute(s,A),x.copy(w);const S=a[A];b.copy(S),b.sub(w.multiplyScalar(w.dot(S))).normalize(),v.crossVectors(x,S);const R=v.dot(c[A])<0?-1:1;r.setXYZW(A,b.x,b.y,b.z,R)}for(let A=0,S=_.length;A<S;++A){const M=_[A],R=M.start,N=M.count;for(let k=R,V=R+N;k<V;k+=3)E(e.getX(k+0)),E(e.getX(k+1)),E(e.getX(k+2))}}computeVertexNormals(){const e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0)i=new vn(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let h=0,f=i.count;h<f;h++)i.setXYZ(h,0,0,0);const s=new L,o=new L,r=new L,a=new L,c=new L,l=new L,u=new L,d=new L;if(e)for(let h=0,f=e.count;h<f;h+=3){const p=e.getX(h+0),y=e.getX(h+1),g=e.getX(h+2);s.fromBufferAttribute(t,p),o.fromBufferAttribute(t,y),r.fromBufferAttribute(t,g),u.subVectors(r,o),d.subVectors(s,o),u.cross(d),a.fromBufferAttribute(i,p),c.fromBufferAttribute(i,y),l.fromBufferAttribute(i,g),a.add(u),c.add(u),l.add(u),i.setXYZ(p,a.x,a.y,a.z),i.setXYZ(y,c.x,c.y,c.z),i.setXYZ(g,l.x,l.y,l.z)}else for(let h=0,f=t.count;h<f;h+=3)s.fromBufferAttribute(t,h+0),o.fromBufferAttribute(t,h+1),r.fromBufferAttribute(t,h+2),u.subVectors(r,o),d.subVectors(s,o),u.cross(d),i.setXYZ(h+0,u.x,u.y,u.z),i.setXYZ(h+1,u.x,u.y,u.z),i.setXYZ(h+2,u.x,u.y,u.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){const e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)Yt.fromBufferAttribute(e,t),Yt.normalize(),e.setXYZ(t,Yt.x,Yt.y,Yt.z)}toNonIndexed(){function e(a,c){const l=a.array,u=a.itemSize,d=a.normalized,h=new l.constructor(c.length*u);let f=0,p=0;for(let y=0,g=c.length;y<g;y++){a.isInterleavedBufferAttribute?f=c[y]*a.data.stride+a.offset:f=c[y]*u;for(let m=0;m<u;m++)h[p++]=l[f++]}return new vn(h,u,d)}if(this.index===null)return console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;const t=new At,i=this.index.array,s=this.attributes;for(const a in s){const c=s[a],l=e(c,i);t.setAttribute(a,l)}const o=this.morphAttributes;for(const a in o){const c=[],l=o[a];for(let u=0,d=l.length;u<d;u++){const h=l[u],f=e(h,i);c.push(f)}t.morphAttributes[a]=c}t.morphTargetsRelative=this.morphTargetsRelative;const r=this.groups;for(let a=0,c=r.length;a<c;a++){const l=r[a];t.addGroup(l.start,l.count,l.materialIndex)}return t}toJSON(){const e={metadata:{version:4.6,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.type,this.name!==""&&(e.name=this.name),Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0){const c=this.parameters;for(const l in c)c[l]!==void 0&&(e[l]=c[l]);return e}e.data={attributes:{}};const t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});const i=this.attributes;for(const c in i){const l=i[c];e.data.attributes[c]=l.toJSON(e.data)}const s={};let o=!1;for(const c in this.morphAttributes){const l=this.morphAttributes[c],u=[];for(let d=0,h=l.length;d<h;d++){const f=l[d];u.push(f.toJSON(e.data))}u.length>0&&(s[c]=u,o=!0)}o&&(e.data.morphAttributes=s,e.data.morphTargetsRelative=this.morphTargetsRelative);const r=this.groups;r.length>0&&(e.data.groups=JSON.parse(JSON.stringify(r)));const a=this.boundingSphere;return a!==null&&(e.data.boundingSphere={center:a.center.toArray(),radius:a.radius}),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;const t={};this.name=e.name;const i=e.index;i!==null&&this.setIndex(i.clone());const s=e.attributes;for(const l in s){const u=s[l];this.setAttribute(l,u.clone(t))}const o=e.morphAttributes;for(const l in o){const u=[],d=o[l];for(let h=0,f=d.length;h<f;h++)u.push(d[h].clone(t));this.morphAttributes[l]=u}this.morphTargetsRelative=e.morphTargetsRelative;const r=e.groups;for(let l=0,u=r.length;l<u;l++){const d=r[l];this.addGroup(d.start,d.count,d.materialIndex)}const a=e.boundingBox;a!==null&&(this.boundingBox=a.clone());const c=e.boundingSphere;return c!==null&&(this.boundingSphere=c.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this}dispose(){this.dispatchEvent({type:"dispose"})}}const vh=new Mt,Hi=new jl,br=new Ma,yh=new L,xr=new L,Sr=new L,Mr=new L,nc=new L,Tr=new L,_h=new L,wr=new L;class U extends Vt{constructor(e=new At,t=new ht){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0&&(this.morphTargetInfluences=e.morphTargetInfluences.slice()),e.morphTargetDictionary!==void 0&&(this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary)),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){const t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){const s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let o=0,r=s.length;o<r;o++){const a=s[o].name||String(o);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=o}}}}getVertexPosition(e,t){const i=this.geometry,s=i.attributes.position,o=i.morphAttributes.position,r=i.morphTargetsRelative;t.fromBufferAttribute(s,e);const a=this.morphTargetInfluences;if(o&&a){Tr.set(0,0,0);for(let c=0,l=o.length;c<l;c++){const u=a[c],d=o[c];u!==0&&(nc.fromBufferAttribute(d,e),r?Tr.addScaledVector(nc,u):Tr.addScaledVector(nc.sub(t),u))}t.add(Tr)}return t}raycast(e,t){const i=this.geometry,s=this.material,o=this.matrixWorld;s!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),br.copy(i.boundingSphere),br.applyMatrix4(o),Hi.copy(e.ray).recast(e.near),!(br.containsPoint(Hi.origin)===!1&&(Hi.intersectSphere(br,yh)===null||Hi.origin.distanceToSquared(yh)>(e.far-e.near)**2))&&(vh.copy(o).invert(),Hi.copy(e.ray).applyMatrix4(vh),!(i.boundingBox!==null&&Hi.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,Hi)))}_computeIntersections(e,t,i){let s;const o=this.geometry,r=this.material,a=o.index,c=o.attributes.position,l=o.attributes.uv,u=o.attributes.uv1,d=o.attributes.normal,h=o.groups,f=o.drawRange;if(a!==null)if(Array.isArray(r))for(let p=0,y=h.length;p<y;p++){const g=h[p],m=r[g.materialIndex],_=Math.max(g.start,f.start),b=Math.min(a.count,Math.min(g.start+g.count,f.start+f.count));for(let v=_,w=b;v<w;v+=3){const x=a.getX(v),E=a.getX(v+1),A=a.getX(v+2);s=Er(this,m,e,i,l,u,d,x,E,A),s&&(s.faceIndex=Math.floor(v/3),s.face.materialIndex=g.materialIndex,t.push(s))}}else{const p=Math.max(0,f.start),y=Math.min(a.count,f.start+f.count);for(let g=p,m=y;g<m;g+=3){const _=a.getX(g),b=a.getX(g+1),v=a.getX(g+2);s=Er(this,r,e,i,l,u,d,_,b,v),s&&(s.faceIndex=Math.floor(g/3),t.push(s))}}else if(c!==void 0)if(Array.isArray(r))for(let p=0,y=h.length;p<y;p++){const g=h[p],m=r[g.materialIndex],_=Math.max(g.start,f.start),b=Math.min(c.count,Math.min(g.start+g.count,f.start+f.count));for(let v=_,w=b;v<w;v+=3){const x=v,E=v+1,A=v+2;s=Er(this,m,e,i,l,u,d,x,E,A),s&&(s.faceIndex=Math.floor(v/3),s.face.materialIndex=g.materialIndex,t.push(s))}}else{const p=Math.max(0,f.start),y=Math.min(c.count,f.start+f.count);for(let g=p,m=y;g<m;g+=3){const _=g,b=g+1,v=g+2;s=Er(this,r,e,i,l,u,d,_,b,v),s&&(s.faceIndex=Math.floor(g/3),t.push(s))}}}}function ix(n,e,t,i,s,o,r,a){let c;if(e.side===on?c=i.intersectTriangle(r,o,s,!0,a):c=i.intersectTriangle(s,o,r,e.side===ki,a),c===null)return null;wr.copy(a),wr.applyMatrix4(n.matrixWorld);const l=t.ray.origin.distanceTo(wr);return l<t.near||l>t.far?null:{distance:l,point:wr.clone(),object:n}}function Er(n,e,t,i,s,o,r,a,c,l){n.getVertexPosition(a,xr),n.getVertexPosition(c,Sr),n.getVertexPosition(l,Mr);const u=ix(n,e,t,i,xr,Sr,Mr,_h);if(u){const d=new L;Tn.getBarycoord(_h,xr,Sr,Mr,d),s&&(u.uv=Tn.getInterpolatedAttribute(s,a,c,l,d,new he)),o&&(u.uv1=Tn.getInterpolatedAttribute(o,a,c,l,d,new he)),r&&(u.normal=Tn.getInterpolatedAttribute(r,a,c,l,d,new L),u.normal.dot(i.direction)>0&&u.normal.multiplyScalar(-1));const h={a,b:c,c:l,normal:new L,materialIndex:0};Tn.getNormal(xr,Sr,Mr,h.normal),u.face=h,u.barycoord=d}return u}class it extends At{constructor(e=1,t=1,i=1,s=1,o=1,r=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:s,heightSegments:o,depthSegments:r};const a=this;s=Math.floor(s),o=Math.floor(o),r=Math.floor(r);const c=[],l=[],u=[],d=[];let h=0,f=0;p("z","y","x",-1,-1,i,t,e,r,o,0),p("z","y","x",1,-1,i,t,-e,r,o,1),p("x","z","y",1,1,e,i,t,s,r,2),p("x","z","y",1,-1,e,i,-t,s,r,3),p("x","y","z",1,-1,e,t,i,s,o,4),p("x","y","z",-1,-1,e,t,-i,s,o,5),this.setIndex(c),this.setAttribute("position",new tt(l,3)),this.setAttribute("normal",new tt(u,3)),this.setAttribute("uv",new tt(d,2));function p(y,g,m,_,b,v,w,x,E,A,S){const M=v/E,R=w/A,N=v/2,k=w/2,V=x/2,$=E+1,z=A+1;let O=0,W=0;const le=new L;for(let ae=0;ae<z;ae++){const ge=ae*R-k;for(let Fe=0;Fe<$;Fe++){const je=Fe*M-N;le[y]=je*_,le[g]=ge*b,le[m]=V,l.push(le.x,le.y,le.z),le[y]=0,le[g]=0,le[m]=x>0?1:-1,u.push(le.x,le.y,le.z),d.push(Fe/E),d.push(1-ae/A),O+=1}}for(let ae=0;ae<A;ae++)for(let ge=0;ge<E;ge++){const Fe=h+ge+$*ae,je=h+ge+$*(ae+1),ee=h+(ge+1)+$*(ae+1),ue=h+(ge+1)+$*ae;c.push(Fe,je,ue),c.push(je,ee,ue),W+=6}a.addGroup(f,W,S),f+=W,h+=O}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new it(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}}function qs(n){const e={};for(const t in n){e[t]={};for(const i in n[t]){const s=n[t][i];s&&(s.isColor||s.isMatrix3||s.isMatrix4||s.isVector2||s.isVector3||s.isVector4||s.isTexture||s.isQuaternion)?s.isRenderTargetTexture?(console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=s.clone():Array.isArray(s)?e[t][i]=s.slice():e[t][i]=s}}return e}function un(n){const e={};for(let t=0;t<n.length;t++){const i=qs(n[t]);for(const s in i)e[s]=i[s]}return e}function sx(n){const e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function sp(n){const e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:pt.workingColorSpace}const ox={clone:qs,merge:un};var rx=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,ax=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`;class fi extends os{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=rx,this.fragmentShader=ax,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=qs(e.uniforms),this.uniformsGroups=sx(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this}toJSON(e){const t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(const s in this.uniforms){const r=this.uniforms[s].value;r&&r.isTexture?t.uniforms[s]={type:"t",value:r.toJSON(e).uuid}:r&&r.isColor?t.uniforms[s]={type:"c",value:r.getHex()}:r&&r.isVector2?t.uniforms[s]={type:"v2",value:r.toArray()}:r&&r.isVector3?t.uniforms[s]={type:"v3",value:r.toArray()}:r&&r.isVector4?t.uniforms[s]={type:"v4",value:r.toArray()}:r&&r.isMatrix3?t.uniforms[s]={type:"m3",value:r.toArray()}:r&&r.isMatrix4?t.uniforms[s]={type:"m4",value:r.toArray()}:t.uniforms[s]={value:r}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;const i={};for(const s in this.extensions)this.extensions[s]===!0&&(i[s]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}}class op extends Vt{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Mt,this.projectionMatrix=new Mt,this.projectionMatrixInverse=new Mt,this.coordinateSystem=ci}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorldInverse.copy(this.matrixWorld).invert()}updateWorldMatrix(e,t){super.updateWorldMatrix(e,t),this.matrixWorldInverse.copy(this.matrixWorld).invert()}clone(){return new this.constructor().copy(this)}}const Si=new L,bh=new he,xh=new he;class Pn extends op{constructor(e=50,t=1,i=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=s,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){const t=.5*this.getFilmHeight()/e;this.fov=zo*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){const e=Math.tan(Bs*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return zo*2*Math.atan(Math.tan(Bs*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,i){Si.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(Si.x,Si.y).multiplyScalar(-e/Si.z),Si.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(Si.x,Si.y).multiplyScalar(-e/Si.z)}getViewSize(e,t){return this.getViewBounds(e,bh,xh),t.subVectors(xh,bh)}setViewOffset(e,t,i,s,o,r){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=o,this.view.height=r,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const e=this.near;let t=e*Math.tan(Bs*.5*this.fov)/this.zoom,i=2*t,s=this.aspect*i,o=-.5*s;const r=this.view;if(this.view!==null&&this.view.enabled){const c=r.fullWidth,l=r.fullHeight;o+=r.offsetX*s/c,t-=r.offsetY*i/l,s*=r.width/c,i*=r.height/l}const a=this.filmOffset;a!==0&&(o+=e*a/this.getFilmWidth()),this.projectionMatrix.makePerspective(o,o+s,t,t-i,e,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){const t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}}const Ms=-90,Ts=1;class cx extends Vt{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;const s=new Pn(Ms,Ts,e,t);s.layers=this.layers,this.add(s);const o=new Pn(Ms,Ts,e,t);o.layers=this.layers,this.add(o);const r=new Pn(Ms,Ts,e,t);r.layers=this.layers,this.add(r);const a=new Pn(Ms,Ts,e,t);a.layers=this.layers,this.add(a);const c=new Pn(Ms,Ts,e,t);c.layers=this.layers,this.add(c);const l=new Pn(Ms,Ts,e,t);l.layers=this.layers,this.add(l)}updateCoordinateSystem(){const e=this.coordinateSystem,t=this.children.concat(),[i,s,o,r,a,c]=t;for(const l of t)this.remove(l);if(e===ci)i.up.set(0,1,0),i.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),o.up.set(0,0,-1),o.lookAt(0,1,0),r.up.set(0,0,1),r.lookAt(0,-1,0),a.up.set(0,1,0),a.lookAt(0,0,1),c.up.set(0,1,0),c.lookAt(0,0,-1);else if(e===da)i.up.set(0,-1,0),i.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),o.up.set(0,0,1),o.lookAt(0,1,0),r.up.set(0,0,-1),r.lookAt(0,-1,0),a.up.set(0,-1,0),a.lookAt(0,0,1),c.up.set(0,-1,0),c.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(const l of t)this.add(l),l.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();const{renderTarget:i,activeMipmapLevel:s}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());const[o,r,a,c,l,u]=this.children,d=e.getRenderTarget(),h=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),p=e.xr.enabled;e.xr.enabled=!1;const y=i.texture.generateMipmaps;i.texture.generateMipmaps=!1,e.setRenderTarget(i,0,s),e.render(t,o),e.setRenderTarget(i,1,s),e.render(t,r),e.setRenderTarget(i,2,s),e.render(t,a),e.setRenderTarget(i,3,s),e.render(t,c),e.setRenderTarget(i,4,s),e.render(t,l),i.texture.generateMipmaps=y,e.setRenderTarget(i,5,s),e.render(t,u),e.setRenderTarget(d,h,f),e.xr.enabled=p,i.texture.needsPMREMUpdate=!0}}class rp extends dn{constructor(e=[],t=$s,i,s,o,r,a,c,l,u){super(e,t,i,s,o,r,a,c,l,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}}class lx extends ns{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;const i={width:e,height:e,depth:1},s=[i,i,i,i,i,i];this.texture=new rp(s,t.mapping,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.format,t.type,t.anisotropy,t.colorSpace),this.texture.isRenderTargetTexture=!0,this.texture.generateMipmaps=t.generateMipmaps!==void 0?t.generateMipmaps:!1,this.texture.minFilter=t.minFilter!==void 0?t.minFilter:$n}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;const i={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new it(5,5,5),o=new fi({name:"CubemapFromEquirect",uniforms:qs(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:on,blending:Pi});o.uniforms.tEquirect.value=t;const r=new U(s,o),a=t.minFilter;return t.minFilter===Yi&&(t.minFilter=$n),new cx(1,10,this).update(e,r),t.minFilter=a,r.geometry.dispose(),r.material.dispose(),this}clear(e,t=!0,i=!0,s=!0){const o=e.getRenderTarget();for(let r=0;r<6;r++)e.setRenderTarget(this,r),e.clear(t,i,s);e.setRenderTarget(o)}}class $e extends Vt{constructor(){super(),this.isGroup=!0,this.type="Group"}}const ux={type:"move"};class ic{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new $e,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new $e,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new L,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new L),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new $e,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new L,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new L),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){const t=this._hand;if(t)for(const i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let s=null,o=null,r=null;const a=this._targetRay,c=this._grip,l=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(l&&e.hand){r=!0;for(const y of e.hand.values()){const g=t.getJointPose(y,i),m=this._getHandJoint(l,y);g!==null&&(m.matrix.fromArray(g.transform.matrix),m.matrix.decompose(m.position,m.rotation,m.scale),m.matrixWorldNeedsUpdate=!0,m.jointRadius=g.radius),m.visible=g!==null}const u=l.joints["index-finger-tip"],d=l.joints["thumb-tip"],h=u.position.distanceTo(d.position),f=.02,p=.005;l.inputState.pinching&&h>f+p?(l.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!l.inputState.pinching&&h<=f-p&&(l.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else c!==null&&e.gripSpace&&(o=t.getPose(e.gripSpace,i),o!==null&&(c.matrix.fromArray(o.transform.matrix),c.matrix.decompose(c.position,c.rotation,c.scale),c.matrixWorldNeedsUpdate=!0,o.linearVelocity?(c.hasLinearVelocity=!0,c.linearVelocity.copy(o.linearVelocity)):c.hasLinearVelocity=!1,o.angularVelocity?(c.hasAngularVelocity=!0,c.angularVelocity.copy(o.angularVelocity)):c.hasAngularVelocity=!1));a!==null&&(s=t.getPose(e.targetRaySpace,i),s===null&&o!==null&&(s=o),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.rotation,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,this.dispatchEvent(ux)))}return a!==null&&(a.visible=s!==null),c!==null&&(c.visible=o!==null),l!==null&&(l.visible=r!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){const i=new $e;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}}class Jl{constructor(e,t=25e-5){this.isFogExp2=!0,this.name="",this.color=new Ze(e),this.density=t}clone(){return new Jl(this.color,this.density)}toJSON(){return{type:"FogExp2",name:this.name,color:this.color.getHex(),density:this.density}}}class ap extends Vt{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Yn,this.environmentIntensity=1,this.environmentRotation=new Yn,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),e.background!==null&&(this.background=e.background.clone()),e.environment!==null&&(this.environment=e.environment.clone()),e.fog!==null&&(this.fog=e.fog.clone()),this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),e.overrideMaterial!==null&&(this.overrideMaterial=e.overrideMaterial.clone()),this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){const t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),this.backgroundBlurriness>0&&(t.object.backgroundBlurriness=this.backgroundBlurriness),this.backgroundIntensity!==1&&(t.object.backgroundIntensity=this.backgroundIntensity),t.object.backgroundRotation=this.backgroundRotation.toArray(),this.environmentIntensity!==1&&(t.object.environmentIntensity=this.environmentIntensity),t.object.environmentRotation=this.environmentRotation.toArray(),t}}class hx{constructor(e,t){this.isInterleavedBuffer=!0,this.array=e,this.stride=t,this.count=e!==void 0?e.length/t:0,this.usage=gl,this.updateRanges=[],this.version=0,this.uuid=Xn()}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.array=new e.array.constructor(e.array),this.count=e.count,this.stride=e.stride,this.usage=e.usage,this}copyAt(e,t,i){e*=this.stride,i*=t.stride;for(let s=0,o=this.stride;s<o;s++)this.array[e+s]=t.array[i+s];return this}set(e,t=0){return this.array.set(e,t),this}clone(e){e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Xn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=this.array.slice(0).buffer);const t=new this.array.constructor(e.arrayBuffers[this.array.buffer._uuid]),i=new this.constructor(t,this.stride);return i.setUsage(this.usage),i}onUpload(e){return this.onUploadCallback=e,this}toJSON(e){return e.arrayBuffers===void 0&&(e.arrayBuffers={}),this.array.buffer._uuid===void 0&&(this.array.buffer._uuid=Xn()),e.arrayBuffers[this.array.buffer._uuid]===void 0&&(e.arrayBuffers[this.array.buffer._uuid]=Array.from(new Uint32Array(this.array.buffer))),{uuid:this.uuid,buffer:this.array.buffer._uuid,type:this.array.constructor.name,stride:this.stride}}}const an=new L;class pa{constructor(e,t,i,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=e,this.itemSize=t,this.offset=i,this.normalized=s}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(e){this.data.needsUpdate=e}applyMatrix4(e){for(let t=0,i=this.data.count;t<i;t++)an.fromBufferAttribute(this,t),an.applyMatrix4(e),this.setXYZ(t,an.x,an.y,an.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)an.fromBufferAttribute(this,t),an.applyNormalMatrix(e),this.setXYZ(t,an.x,an.y,an.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)an.fromBufferAttribute(this,t),an.transformDirection(e),this.setXYZ(t,an.x,an.y,an.z);return this}getComponent(e,t){let i=this.array[e*this.data.stride+this.offset+t];return this.normalized&&(i=zn(i,this.array)),i}setComponent(e,t,i){return this.normalized&&(i=_t(i,this.array)),this.data.array[e*this.data.stride+this.offset+t]=i,this}setX(e,t){return this.normalized&&(t=_t(t,this.array)),this.data.array[e*this.data.stride+this.offset]=t,this}setY(e,t){return this.normalized&&(t=_t(t,this.array)),this.data.array[e*this.data.stride+this.offset+1]=t,this}setZ(e,t){return this.normalized&&(t=_t(t,this.array)),this.data.array[e*this.data.stride+this.offset+2]=t,this}setW(e,t){return this.normalized&&(t=_t(t,this.array)),this.data.array[e*this.data.stride+this.offset+3]=t,this}getX(e){let t=this.data.array[e*this.data.stride+this.offset];return this.normalized&&(t=zn(t,this.array)),t}getY(e){let t=this.data.array[e*this.data.stride+this.offset+1];return this.normalized&&(t=zn(t,this.array)),t}getZ(e){let t=this.data.array[e*this.data.stride+this.offset+2];return this.normalized&&(t=zn(t,this.array)),t}getW(e){let t=this.data.array[e*this.data.stride+this.offset+3];return this.normalized&&(t=zn(t,this.array)),t}setXY(e,t,i){return e=e*this.data.stride+this.offset,this.normalized&&(t=_t(t,this.array),i=_t(i,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this}setXYZ(e,t,i,s){return e=e*this.data.stride+this.offset,this.normalized&&(t=_t(t,this.array),i=_t(i,this.array),s=_t(s,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this}setXYZW(e,t,i,s,o){return e=e*this.data.stride+this.offset,this.normalized&&(t=_t(t,this.array),i=_t(i,this.array),s=_t(s,this.array),o=_t(o,this.array)),this.data.array[e+0]=t,this.data.array[e+1]=i,this.data.array[e+2]=s,this.data.array[e+3]=o,this}clone(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");const t=[];for(let i=0;i<this.count;i++){const s=i*this.data.stride+this.offset;for(let o=0;o<this.itemSize;o++)t.push(this.data.array[s+o])}return new vn(new this.array.constructor(t),this.itemSize,this.normalized)}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.clone(e)),new pa(e.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(e){if(e===void 0){console.log("THREE.InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");const t=[];for(let i=0;i<this.count;i++){const s=i*this.data.stride+this.offset;for(let o=0;o<this.itemSize;o++)t.push(this.data.array[s+o])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:t,normalized:this.normalized}}else return e.interleavedBuffers===void 0&&(e.interleavedBuffers={}),e.interleavedBuffers[this.data.uuid]===void 0&&(e.interleavedBuffers[this.data.uuid]=this.data.toJSON(e)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}}class cp extends os{constructor(e){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new Ze(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.rotation=e.rotation,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}}let ws;const po=new L,Es=new L,As=new L,Cs=new he,mo=new he,lp=new Mt,Ar=new L,go=new L,Cr=new L,Sh=new he,sc=new he,Mh=new he;class dx extends Vt{constructor(e=new cp){if(super(),this.isSprite=!0,this.type="Sprite",ws===void 0){ws=new At;const t=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),i=new hx(t,5);ws.setIndex([0,1,2,0,2,3]),ws.setAttribute("position",new pa(i,3,0,!1)),ws.setAttribute("uv",new pa(i,2,3,!1))}this.geometry=ws,this.material=e,this.center=new he(.5,.5)}raycast(e,t){e.camera===null&&console.error('THREE.Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),Es.setFromMatrixScale(this.matrixWorld),lp.copy(e.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(e.camera.matrixWorldInverse,this.matrixWorld),As.setFromMatrixPosition(this.modelViewMatrix),e.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&Es.multiplyScalar(-As.z);const i=this.material.rotation;let s,o;i!==0&&(o=Math.cos(i),s=Math.sin(i));const r=this.center;Pr(Ar.set(-.5,-.5,0),As,r,Es,s,o),Pr(go.set(.5,-.5,0),As,r,Es,s,o),Pr(Cr.set(.5,.5,0),As,r,Es,s,o),Sh.set(0,0),sc.set(1,0),Mh.set(1,1);let a=e.ray.intersectTriangle(Ar,go,Cr,!1,po);if(a===null&&(Pr(go.set(-.5,.5,0),As,r,Es,s,o),sc.set(0,1),a=e.ray.intersectTriangle(Ar,Cr,go,!1,po),a===null))return;const c=e.ray.origin.distanceTo(po);c<e.near||c>e.far||t.push({distance:c,point:po.clone(),uv:Tn.getInterpolation(po,Ar,go,Cr,Sh,sc,Mh,new he),face:null,object:this})}copy(e,t){return super.copy(e,t),e.center!==void 0&&this.center.copy(e.center),this.material=e.material,this}}function Pr(n,e,t,i,s,o){Cs.subVectors(n,t).addScalar(.5).multiply(i),s!==void 0?(mo.x=o*Cs.x-s*Cs.y,mo.y=s*Cs.x+o*Cs.y):mo.copy(Cs),n.copy(e),n.x+=mo.x,n.y+=mo.y,n.applyMatrix4(lp)}const Rr=new L,Th=new L;class fx extends Vt{constructor(){super(),this.isLOD=!0,this._currentLevel=0,this.type="LOD",Object.defineProperties(this,{levels:{enumerable:!0,value:[]}}),this.autoUpdate=!0}copy(e){super.copy(e,!1);const t=e.levels;for(let i=0,s=t.length;i<s;i++){const o=t[i];this.addLevel(o.object.clone(),o.distance,o.hysteresis)}return this.autoUpdate=e.autoUpdate,this}addLevel(e,t=0,i=0){t=Math.abs(t);const s=this.levels;let o;for(o=0;o<s.length&&!(t<s[o].distance);o++);return s.splice(o,0,{distance:t,hysteresis:i,object:e}),this.add(e),this}removeLevel(e){const t=this.levels;for(let i=0;i<t.length;i++)if(t[i].distance===e){const s=t.splice(i,1);return this.remove(s[0].object),!0}return!1}getCurrentLevel(){return this._currentLevel}getObjectForDistance(e){const t=this.levels;if(t.length>0){let i,s;for(i=1,s=t.length;i<s;i++){let o=t[i].distance;if(t[i].object.visible&&(o-=o*t[i].hysteresis),e<o)break}return t[i-1].object}return null}raycast(e,t){if(this.levels.length>0){Rr.setFromMatrixPosition(this.matrixWorld);const s=e.ray.origin.distanceTo(Rr);this.getObjectForDistance(s).raycast(e,t)}}update(e){const t=this.levels;if(t.length>1){Rr.setFromMatrixPosition(e.matrixWorld),Th.setFromMatrixPosition(this.matrixWorld);const i=Rr.distanceTo(Th)/e.zoom;t[0].object.visible=!0;let s,o;for(s=1,o=t.length;s<o;s++){let r=t[s].distance;if(t[s].object.visible&&(r-=r*t[s].hysteresis),i>=r)t[s-1].object.visible=!1,t[s].object.visible=!0;else break}for(this._currentLevel=s-1;s<o;s++)t[s].object.visible=!1}}toJSON(e){const t=super.toJSON(e);this.autoUpdate===!1&&(t.object.autoUpdate=!1),t.object.levels=[];const i=this.levels;for(let s=0,o=i.length;s<o;s++){const r=i[s];t.object.levels.push({object:r.object.uuid,distance:r.distance,hysteresis:r.hysteresis})}return t}}const oc=new L,px=new L,mx=new Ke;class oi{constructor(e=new L(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,s){return this.normal.set(e,t,i),this.constant=s,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){const s=oc.subVectors(i,t).cross(px.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(s,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){const e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t){const i=e.delta(oc),s=this.normal.dot(i);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;const o=-(e.start.dot(this.normal)+this.constant)/s;return o<0||o>1?null:t.copy(e.start).addScaledVector(i,o)}intersectsLine(e){const t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){const i=t||mx.getNormalMatrix(e),s=this.coplanarPoint(oc).applyMatrix4(e),o=this.normal.applyMatrix3(i).normalize();return this.constant=-s.dot(o),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}}const Gi=new Ma,Lr=new L;class Kl{constructor(e=new oi,t=new oi,i=new oi,s=new oi,o=new oi,r=new oi){this.planes=[e,t,i,s,o,r]}set(e,t,i,s,o,r){const a=this.planes;return a[0].copy(e),a[1].copy(t),a[2].copy(i),a[3].copy(s),a[4].copy(o),a[5].copy(r),this}copy(e){const t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=ci){const i=this.planes,s=e.elements,o=s[0],r=s[1],a=s[2],c=s[3],l=s[4],u=s[5],d=s[6],h=s[7],f=s[8],p=s[9],y=s[10],g=s[11],m=s[12],_=s[13],b=s[14],v=s[15];if(i[0].setComponents(c-o,h-l,g-f,v-m).normalize(),i[1].setComponents(c+o,h+l,g+f,v+m).normalize(),i[2].setComponents(c+r,h+u,g+p,v+_).normalize(),i[3].setComponents(c-r,h-u,g-p,v-_).normalize(),i[4].setComponents(c-a,h-d,g-y,v-b).normalize(),t===ci)i[5].setComponents(c+a,h+d,g+y,v+b).normalize();else if(t===da)i[5].setComponents(a,d,y,b).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Gi.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{const t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Gi.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Gi)}intersectsSprite(e){return Gi.center.set(0,0,0),Gi.radius=.7071067811865476,Gi.applyMatrix4(e.matrixWorld),this.intersectsSphere(Gi)}intersectsSphere(e){const t=this.planes,i=e.center,s=-e.radius;for(let o=0;o<6;o++)if(t[o].distanceToPoint(i)<s)return!1;return!0}intersectsBox(e){const t=this.planes;for(let i=0;i<6;i++){const s=t[i];if(Lr.x=s.normal.x>0?e.max.x:e.min.x,Lr.y=s.normal.y>0?e.max.y:e.min.y,Lr.z=s.normal.z>0?e.max.z:e.min.z,s.distanceToPoint(Lr)<0)return!1}return!0}containsPoint(e){const t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}}class Ji extends os{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new Ze(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}}const ma=new L,ga=new L,wh=new Mt,vo=new jl,Ir=new Ma,rc=new L,Eh=new L;class Fo extends Vt{constructor(e=new At,t=new Ji){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){const e=this.geometry;if(e.index===null){const t=e.attributes.position,i=[0];for(let s=1,o=t.count;s<o;s++)ma.fromBufferAttribute(t,s-1),ga.fromBufferAttribute(t,s),i[s]=i[s-1],i[s]+=ma.distanceTo(ga);e.setAttribute("lineDistance",new tt(i,1))}else console.warn("THREE.Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}raycast(e,t){const i=this.geometry,s=this.matrixWorld,o=e.params.Line.threshold,r=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),Ir.copy(i.boundingSphere),Ir.applyMatrix4(s),Ir.radius+=o,e.ray.intersectsSphere(Ir)===!1)return;wh.copy(s).invert(),vo.copy(e.ray).applyMatrix4(wh);const a=o/((this.scale.x+this.scale.y+this.scale.z)/3),c=a*a,l=this.isLineSegments?2:1,u=i.index,h=i.attributes.position;if(u!==null){const f=Math.max(0,r.start),p=Math.min(u.count,r.start+r.count);for(let y=f,g=p-1;y<g;y+=l){const m=u.getX(y),_=u.getX(y+1),b=Dr(this,e,vo,c,m,_,y);b&&t.push(b)}if(this.isLineLoop){const y=u.getX(p-1),g=u.getX(f),m=Dr(this,e,vo,c,y,g,p-1);m&&t.push(m)}}else{const f=Math.max(0,r.start),p=Math.min(h.count,r.start+r.count);for(let y=f,g=p-1;y<g;y+=l){const m=Dr(this,e,vo,c,y,y+1,y);m&&t.push(m)}if(this.isLineLoop){const y=Dr(this,e,vo,c,p-1,f,p-1);y&&t.push(y)}}}updateMorphTargets(){const t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){const s=t[i[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let o=0,r=s.length;o<r;o++){const a=s[o].name||String(o);this.morphTargetInfluences.push(0),this.morphTargetDictionary[a]=o}}}}}function Dr(n,e,t,i,s,o,r){const a=n.geometry.attributes.position;if(ma.fromBufferAttribute(a,s),ga.fromBufferAttribute(a,o),t.distanceSqToSegment(ma,ga,rc,Eh)>i)return;rc.applyMatrix4(n.matrixWorld);const l=e.ray.origin.distanceTo(rc);if(!(l<e.near||l>e.far))return{distance:l,point:Eh.clone().applyMatrix4(n.matrixWorld),index:r,face:null,faceIndex:null,barycoord:null,object:n}}const Ah=new L,Ch=new L;class Ph extends Fo{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){const e=this.geometry;if(e.index===null){const t=e.attributes.position,i=[];for(let s=0,o=t.count;s<o;s+=2)Ah.fromBufferAttribute(t,s),Ch.fromBufferAttribute(t,s+1),i[s]=s===0?0:i[s-1],i[s+1]=i[s]+Ah.distanceTo(Ch);e.setAttribute("lineDistance",new tt(i,1))}else console.warn("THREE.LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}}class gx extends Fo{constructor(e,t){super(e,t),this.isLineLoop=!0,this.type="LineLoop"}}class Ln extends dn{constructor(e,t,i,s,o,r,a,c,l){super(e,t,i,s,o,r,a,c,l),this.isCanvasTexture=!0,this.needsUpdate=!0}}class up extends dn{constructor(e,t,i=ts,s,o,r,a=Hn,c=Hn,l,u=Bo){if(u!==Bo&&u!==Oo)throw new Error("DepthTexture format must be either THREE.DepthFormat or THREE.DepthStencilFormat");super(null,s,o,r,a,c,u,i,l),this.isDepthTexture=!0,this.image={width:e,height:t},this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new ql(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){const t=super.toJSON(e);return this.compareFunction!==null&&(t.compareFunction=this.compareFunction),t}}class Jn{constructor(){this.type="Curve",this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){console.warn("THREE.Curve: .getPoint() not implemented.")}getPointAt(e,t){const i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){const t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){const t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){const e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;const t=[];let i,s=this.getPoint(0),o=0;t.push(0);for(let r=1;r<=e;r++)i=this.getPoint(r/e),o+=i.distanceTo(s),t.push(o),s=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t=null){const i=this.getLengths();let s=0;const o=i.length;let r;t?r=t:r=e*i[o-1];let a=0,c=o-1,l;for(;a<=c;)if(s=Math.floor(a+(c-a)/2),l=i[s]-r,l<0)a=s+1;else if(l>0)c=s-1;else{c=s;break}if(s=c,i[s]===r)return s/(o-1);const u=i[s],h=i[s+1]-u,f=(r-u)/h;return(s+f)/(o-1)}getTangent(e,t){let s=e-1e-4,o=e+1e-4;s<0&&(s=0),o>1&&(o=1);const r=this.getPoint(s),a=this.getPoint(o),c=t||(r.isVector2?new he:new L);return c.copy(a).sub(r).normalize(),c}getTangentAt(e,t){const i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t=!1){const i=new L,s=[],o=[],r=[],a=new L,c=new Mt;for(let f=0;f<=e;f++){const p=f/e;s[f]=this.getTangentAt(p,new L)}o[0]=new L,r[0]=new L;let l=Number.MAX_VALUE;const u=Math.abs(s[0].x),d=Math.abs(s[0].y),h=Math.abs(s[0].z);u<=l&&(l=u,i.set(1,0,0)),d<=l&&(l=d,i.set(0,1,0)),h<=l&&i.set(0,0,1),a.crossVectors(s[0],i).normalize(),o[0].crossVectors(s[0],a),r[0].crossVectors(s[0],o[0]);for(let f=1;f<=e;f++){if(o[f]=o[f-1].clone(),r[f]=r[f-1].clone(),a.crossVectors(s[f-1],s[f]),a.length()>Number.EPSILON){a.normalize();const p=Math.acos(ot(s[f-1].dot(s[f]),-1,1));o[f].applyMatrix4(c.makeRotationAxis(a,p))}r[f].crossVectors(s[f],o[f])}if(t===!0){let f=Math.acos(ot(o[0].dot(o[e]),-1,1));f/=e,s[0].dot(a.crossVectors(o[0],o[e]))>0&&(f=-f);for(let p=1;p<=e;p++)o[p].applyMatrix4(c.makeRotationAxis(s[p],f*p)),r[p].crossVectors(s[p],o[p])}return{tangents:s,normals:o,binormals:r}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}toJSON(){const e={metadata:{version:4.6,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this}}class Ql extends Jn{constructor(e=0,t=0,i=1,s=1,o=0,r=Math.PI*2,a=!1,c=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=s,this.aStartAngle=o,this.aEndAngle=r,this.aClockwise=a,this.aRotation=c}getPoint(e,t=new he){const i=t,s=Math.PI*2;let o=this.aEndAngle-this.aStartAngle;const r=Math.abs(o)<Number.EPSILON;for(;o<0;)o+=s;for(;o>s;)o-=s;o<Number.EPSILON&&(r?o=0:o=s),this.aClockwise===!0&&!r&&(o===s?o=-s:o=o-s);const a=this.aStartAngle+e*o;let c=this.aX+this.xRadius*Math.cos(a),l=this.aY+this.yRadius*Math.sin(a);if(this.aRotation!==0){const u=Math.cos(this.aRotation),d=Math.sin(this.aRotation),h=c-this.aX,f=l-this.aY;c=h*u-f*d+this.aX,l=h*d+f*u+this.aY}return i.set(c,l)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){const e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}}class vx extends Ql{constructor(e,t,i,s,o,r){super(e,t,i,i,s,o,r),this.isArcCurve=!0,this.type="ArcCurve"}}function eu(){let n=0,e=0,t=0,i=0;function s(o,r,a,c){n=o,e=a,t=-3*o+3*r-2*a-c,i=2*o-2*r+a+c}return{initCatmullRom:function(o,r,a,c,l){s(r,a,l*(a-o),l*(c-r))},initNonuniformCatmullRom:function(o,r,a,c,l,u,d){let h=(r-o)/l-(a-o)/(l+u)+(a-r)/u,f=(a-r)/u-(c-r)/(u+d)+(c-a)/d;h*=u,f*=u,s(r,a,h,f)},calc:function(o){const r=o*o,a=r*o;return n+e*o+t*r+i*a}}}const kr=new L,ac=new eu,cc=new eu,lc=new eu;class Ds extends Jn{constructor(e=[],t=!1,i="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=s}getPoint(e,t=new L){const i=t,s=this.points,o=s.length,r=(o-(this.closed?0:1))*e;let a=Math.floor(r),c=r-a;this.closed?a+=a>0?0:(Math.floor(Math.abs(a)/o)+1)*o:c===0&&a===o-1&&(a=o-2,c=1);let l,u;this.closed||a>0?l=s[(a-1)%o]:(kr.subVectors(s[0],s[1]).add(s[0]),l=kr);const d=s[a%o],h=s[(a+1)%o];if(this.closed||a+2<o?u=s[(a+2)%o]:(kr.subVectors(s[o-1],s[o-2]).add(s[o-1]),u=kr),this.curveType==="centripetal"||this.curveType==="chordal"){const f=this.curveType==="chordal"?.5:.25;let p=Math.pow(l.distanceToSquared(d),f),y=Math.pow(d.distanceToSquared(h),f),g=Math.pow(h.distanceToSquared(u),f);y<1e-4&&(y=1),p<1e-4&&(p=y),g<1e-4&&(g=y),ac.initNonuniformCatmullRom(l.x,d.x,h.x,u.x,p,y,g),cc.initNonuniformCatmullRom(l.y,d.y,h.y,u.y,p,y,g),lc.initNonuniformCatmullRom(l.z,d.z,h.z,u.z,p,y,g)}else this.curveType==="catmullrom"&&(ac.initCatmullRom(l.x,d.x,h.x,u.x,this.tension),cc.initCatmullRom(l.y,d.y,h.y,u.y,this.tension),lc.initCatmullRom(l.z,d.z,h.z,u.z,this.tension));return i.set(ac.calc(c),cc.calc(c),lc.calc(c)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){const s=e.points[t];this.points.push(s.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){const e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){const s=this.points[t];e.points.push(s.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){const s=e.points[t];this.points.push(new L().fromArray(s))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}}function Rh(n,e,t,i,s){const o=(i-e)*.5,r=(s-t)*.5,a=n*n,c=n*a;return(2*t-2*i+o+r)*c+(-3*t+3*i-2*o-r)*a+o*n+t}function yx(n,e){const t=1-n;return t*t*e}function _x(n,e){return 2*(1-n)*n*e}function bx(n,e){return n*n*e}function Po(n,e,t,i){return yx(n,e)+_x(n,t)+bx(n,i)}function xx(n,e){const t=1-n;return t*t*t*e}function Sx(n,e){const t=1-n;return 3*t*t*n*e}function Mx(n,e){return 3*(1-n)*n*n*e}function Tx(n,e){return n*n*n*e}function Ro(n,e,t,i,s){return xx(n,e)+Sx(n,t)+Mx(n,i)+Tx(n,s)}class hp extends Jn{constructor(e=new he,t=new he,i=new he,s=new he){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new he){const i=t,s=this.v0,o=this.v1,r=this.v2,a=this.v3;return i.set(Ro(e,s.x,o.x,r.x,a.x),Ro(e,s.y,o.y,r.y,a.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){const e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}}class wx extends Jn{constructor(e=new L,t=new L,i=new L,s=new L){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=s}getPoint(e,t=new L){const i=t,s=this.v0,o=this.v1,r=this.v2,a=this.v3;return i.set(Ro(e,s.x,o.x,r.x,a.x),Ro(e,s.y,o.y,r.y,a.y),Ro(e,s.z,o.z,r.z,a.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){const e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}}class dp extends Jn{constructor(e=new he,t=new he){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new he){const i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new he){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){const e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}}class Ex extends Jn{constructor(e=new L,t=new L){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new L){const i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new L){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){const e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}}class fp extends Jn{constructor(e=new he,t=new he,i=new he){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new he){const i=t,s=this.v0,o=this.v1,r=this.v2;return i.set(Po(e,s.x,o.x,r.x),Po(e,s.y,o.y,r.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){const e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}}class pp extends Jn{constructor(e=new L,t=new L,i=new L){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new L){const i=t,s=this.v0,o=this.v1,r=this.v2;return i.set(Po(e,s.x,o.x,r.x),Po(e,s.y,o.y,r.y),Po(e,s.z,o.z,r.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){const e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}}class mp extends Jn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new he){const i=t,s=this.points,o=(s.length-1)*e,r=Math.floor(o),a=o-r,c=s[r===0?r:r-1],l=s[r],u=s[r>s.length-2?s.length-1:r+1],d=s[r>s.length-3?s.length-1:r+2];return i.set(Rh(a,c.x,l.x,u.x,d.x),Rh(a,c.y,l.y,u.y,d.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){const s=e.points[t];this.points.push(s.clone())}return this}toJSON(){const e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){const s=this.points[t];e.points.push(s.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){const s=e.points[t];this.points.push(new he().fromArray(s))}return this}}var va=Object.freeze({__proto__:null,ArcCurve:vx,CatmullRomCurve3:Ds,CubicBezierCurve:hp,CubicBezierCurve3:wx,EllipseCurve:Ql,LineCurve:dp,LineCurve3:Ex,QuadraticBezierCurve:fp,QuadraticBezierCurve3:pp,SplineCurve:mp});class Ax extends Jn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1}add(e){this.curves.push(e)}closePath(){const e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){const i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new va[i](t,e))}return this}getPoint(e,t){const i=e*this.getLength(),s=this.getCurveLengths();let o=0;for(;o<s.length;){if(s[o]>=i){const r=s[o]-i,a=this.curves[o],c=a.getLength(),l=c===0?0:1-r/c;return a.getPointAt(l,t)}o++}return null}getLength(){const e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;const e=[];let t=0;for(let i=0,s=this.curves.length;i<s;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){const t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){const t=[];let i;for(let s=0,o=this.curves;s<o.length;s++){const r=o[s],a=r.isEllipseCurve?e*2:r.isLineCurve||r.isLineCurve3?1:r.isSplineCurve?e*r.points.length:e,c=r.getPoints(a);for(let l=0;l<c.length;l++){const u=c[l];i&&i.equals(u)||(t.push(u),i=u)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){const s=e.curves[t];this.curves.push(s.clone())}return this.autoClose=e.autoClose,this}toJSON(){const e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){const s=this.curves[t];e.curves.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){const s=e.curves[t];this.curves.push(new va[s.type]().fromJSON(s))}return this}}class vl extends Ax{constructor(e){super(),this.type="Path",this.currentPoint=new he,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){const i=new dp(this.currentPoint.clone(),new he(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,s){const o=new fp(this.currentPoint.clone(),new he(e,t),new he(i,s));return this.curves.push(o),this.currentPoint.set(i,s),this}bezierCurveTo(e,t,i,s,o,r){const a=new hp(this.currentPoint.clone(),new he(e,t),new he(i,s),new he(o,r));return this.curves.push(a),this.currentPoint.set(o,r),this}splineThru(e){const t=[this.currentPoint.clone()].concat(e),i=new mp(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,s,o,r){const a=this.currentPoint.x,c=this.currentPoint.y;return this.absarc(e+a,t+c,i,s,o,r),this}absarc(e,t,i,s,o,r){return this.absellipse(e,t,i,i,s,o,r),this}ellipse(e,t,i,s,o,r,a,c){const l=this.currentPoint.x,u=this.currentPoint.y;return this.absellipse(e+l,t+u,i,s,o,r,a,c),this}absellipse(e,t,i,s,o,r,a,c){const l=new Ql(e,t,i,s,o,r,a,c);if(this.curves.length>0){const d=l.getPoint(0);d.equals(this.currentPoint)||this.lineTo(d.x,d.y)}this.curves.push(l);const u=l.getPoint(1);return this.currentPoint.copy(u),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){const e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}}class qo extends At{constructor(e=[new he(0,-.5),new he(.5,0),new he(0,.5)],t=12,i=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:s},t=Math.floor(t),s=ot(s,0,Math.PI*2);const o=[],r=[],a=[],c=[],l=[],u=1/t,d=new L,h=new he,f=new L,p=new L,y=new L;let g=0,m=0;for(let _=0;_<=e.length-1;_++)switch(_){case 0:g=e[_+1].x-e[_].x,m=e[_+1].y-e[_].y,f.x=m*1,f.y=-g,f.z=m*0,y.copy(f),f.normalize(),c.push(f.x,f.y,f.z);break;case e.length-1:c.push(y.x,y.y,y.z);break;default:g=e[_+1].x-e[_].x,m=e[_+1].y-e[_].y,f.x=m*1,f.y=-g,f.z=m*0,p.copy(f),f.x+=y.x,f.y+=y.y,f.z+=y.z,f.normalize(),c.push(f.x,f.y,f.z),y.copy(p)}for(let _=0;_<=t;_++){const b=i+_*u*s,v=Math.sin(b),w=Math.cos(b);for(let x=0;x<=e.length-1;x++){d.x=e[x].x*v,d.y=e[x].y,d.z=e[x].x*w,r.push(d.x,d.y,d.z),h.x=_/t,h.y=x/(e.length-1),a.push(h.x,h.y);const E=c[3*x+0]*v,A=c[3*x+1],S=c[3*x+0]*w;l.push(E,A,S)}}for(let _=0;_<t;_++)for(let b=0;b<e.length-1;b++){const v=b+_*e.length,w=v,x=v+e.length,E=v+e.length+1,A=v+1;o.push(w,x,A),o.push(E,A,x)}this.setIndex(o),this.setAttribute("position",new tt(r,3)),this.setAttribute("uv",new tt(a,2)),this.setAttribute("normal",new tt(l,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new qo(e.points,e.segments,e.phiStart,e.phiLength)}}class Ut extends qo{constructor(e=1,t=1,i=4,s=8){const o=new vl;o.absarc(0,-t/2,e,Math.PI*1.5,0),o.absarc(0,t/2,e,0,Math.PI*.5),super(o.getPoints(i),s),this.type="CapsuleGeometry",this.parameters={radius:e,length:t,capSegments:i,radialSegments:s}}static fromJSON(e){return new Ut(e.radius,e.length,e.capSegments,e.radialSegments)}}class Cn extends At{constructor(e=1,t=32,i=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:s},t=Math.max(3,t);const o=[],r=[],a=[],c=[],l=new L,u=new he;r.push(0,0,0),a.push(0,0,1),c.push(.5,.5);for(let d=0,h=3;d<=t;d++,h+=3){const f=i+d/t*s;l.x=e*Math.cos(f),l.y=e*Math.sin(f),r.push(l.x,l.y,l.z),a.push(0,0,1),u.x=(r[h]/e+1)/2,u.y=(r[h+1]/e+1)/2,c.push(u.x,u.y)}for(let d=1;d<=t;d++)o.push(d,d+1,0);this.setIndex(o),this.setAttribute("position",new tt(r,3)),this.setAttribute("normal",new tt(a,3)),this.setAttribute("uv",new tt(c,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Cn(e.radius,e.segments,e.thetaStart,e.thetaLength)}}class st extends At{constructor(e=1,t=1,i=1,s=32,o=1,r=!1,a=0,c=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:s,heightSegments:o,openEnded:r,thetaStart:a,thetaLength:c};const l=this;s=Math.floor(s),o=Math.floor(o);const u=[],d=[],h=[],f=[];let p=0;const y=[],g=i/2;let m=0;_(),r===!1&&(e>0&&b(!0),t>0&&b(!1)),this.setIndex(u),this.setAttribute("position",new tt(d,3)),this.setAttribute("normal",new tt(h,3)),this.setAttribute("uv",new tt(f,2));function _(){const v=new L,w=new L;let x=0;const E=(t-e)/i;for(let A=0;A<=o;A++){const S=[],M=A/o,R=M*(t-e)+e;for(let N=0;N<=s;N++){const k=N/s,V=k*c+a,$=Math.sin(V),z=Math.cos(V);w.x=R*$,w.y=-M*i+g,w.z=R*z,d.push(w.x,w.y,w.z),v.set($,E,z).normalize(),h.push(v.x,v.y,v.z),f.push(k,1-M),S.push(p++)}y.push(S)}for(let A=0;A<s;A++)for(let S=0;S<o;S++){const M=y[S][A],R=y[S+1][A],N=y[S+1][A+1],k=y[S][A+1];(e>0||S!==0)&&(u.push(M,R,k),x+=3),(t>0||S!==o-1)&&(u.push(R,N,k),x+=3)}l.addGroup(m,x,0),m+=x}function b(v){const w=p,x=new he,E=new L;let A=0;const S=v===!0?e:t,M=v===!0?1:-1;for(let N=1;N<=s;N++)d.push(0,g*M,0),h.push(0,M,0),f.push(.5,.5),p++;const R=p;for(let N=0;N<=s;N++){const V=N/s*c+a,$=Math.cos(V),z=Math.sin(V);E.x=S*z,E.y=g*M,E.z=S*$,d.push(E.x,E.y,E.z),h.push(0,M,0),x.x=$*.5+.5,x.y=z*.5*M+.5,f.push(x.x,x.y),p++}for(let N=0;N<s;N++){const k=w+N,V=R+N;v===!0?u.push(V,V+1,k):u.push(V+1,V,k),A+=3}l.addGroup(m,A,v===!0?1:2),m+=A}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new st(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}}class is extends st{constructor(e=1,t=1,i=32,s=1,o=!1,r=0,a=Math.PI*2){super(0,e,t,i,s,o,r,a),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:s,openEnded:o,thetaStart:r,thetaLength:a}}static fromJSON(e){return new is(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}}class Ta extends At{constructor(e=[],t=[],i=1,s=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:s};const o=[],r=[];a(s),l(i),u(),this.setAttribute("position",new tt(o,3)),this.setAttribute("normal",new tt(o.slice(),3)),this.setAttribute("uv",new tt(r,2)),s===0?this.computeVertexNormals():this.normalizeNormals();function a(_){const b=new L,v=new L,w=new L;for(let x=0;x<t.length;x+=3)f(t[x+0],b),f(t[x+1],v),f(t[x+2],w),c(b,v,w,_)}function c(_,b,v,w){const x=w+1,E=[];for(let A=0;A<=x;A++){E[A]=[];const S=_.clone().lerp(v,A/x),M=b.clone().lerp(v,A/x),R=x-A;for(let N=0;N<=R;N++)N===0&&A===x?E[A][N]=S:E[A][N]=S.clone().lerp(M,N/R)}for(let A=0;A<x;A++)for(let S=0;S<2*(x-A)-1;S++){const M=Math.floor(S/2);S%2===0?(h(E[A][M+1]),h(E[A+1][M]),h(E[A][M])):(h(E[A][M+1]),h(E[A+1][M+1]),h(E[A+1][M]))}}function l(_){const b=new L;for(let v=0;v<o.length;v+=3)b.x=o[v+0],b.y=o[v+1],b.z=o[v+2],b.normalize().multiplyScalar(_),o[v+0]=b.x,o[v+1]=b.y,o[v+2]=b.z}function u(){const _=new L;for(let b=0;b<o.length;b+=3){_.x=o[b+0],_.y=o[b+1],_.z=o[b+2];const v=g(_)/2/Math.PI+.5,w=m(_)/Math.PI+.5;r.push(v,1-w)}p(),d()}function d(){for(let _=0;_<r.length;_+=6){const b=r[_+0],v=r[_+2],w=r[_+4],x=Math.max(b,v,w),E=Math.min(b,v,w);x>.9&&E<.1&&(b<.2&&(r[_+0]+=1),v<.2&&(r[_+2]+=1),w<.2&&(r[_+4]+=1))}}function h(_){o.push(_.x,_.y,_.z)}function f(_,b){const v=_*3;b.x=e[v+0],b.y=e[v+1],b.z=e[v+2]}function p(){const _=new L,b=new L,v=new L,w=new L,x=new he,E=new he,A=new he;for(let S=0,M=0;S<o.length;S+=9,M+=6){_.set(o[S+0],o[S+1],o[S+2]),b.set(o[S+3],o[S+4],o[S+5]),v.set(o[S+6],o[S+7],o[S+8]),x.set(r[M+0],r[M+1]),E.set(r[M+2],r[M+3]),A.set(r[M+4],r[M+5]),w.copy(_).add(b).add(v).divideScalar(3);const R=g(w);y(x,M+0,_,R),y(E,M+2,b,R),y(A,M+4,v,R)}}function y(_,b,v,w){w<0&&_.x===1&&(r[b]=_.x-1),v.x===0&&v.z===0&&(r[b]=w/2/Math.PI+.5)}function g(_){return Math.atan2(_.z,-_.x)}function m(_){return Math.atan2(-_.y,Math.sqrt(_.x*_.x+_.z*_.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Ta(e.vertices,e.indices,e.radius,e.details)}}class tu extends Ta{constructor(e=1,t=0){const i=(1+Math.sqrt(5))/2,s=1/i,o=[-1,-1,-1,-1,-1,1,-1,1,-1,-1,1,1,1,-1,-1,1,-1,1,1,1,-1,1,1,1,0,-s,-i,0,-s,i,0,s,-i,0,s,i,-s,-i,0,-s,i,0,s,-i,0,s,i,0,-i,0,-s,i,0,-s,-i,0,s,i,0,s],r=[3,11,7,3,7,15,3,15,13,7,19,17,7,17,6,7,6,15,17,4,8,17,8,10,17,10,6,8,0,16,8,16,2,8,2,10,0,12,1,0,1,18,0,18,16,6,10,2,6,2,13,6,13,15,2,16,18,2,18,3,2,3,13,18,1,9,18,9,11,18,11,3,4,14,12,4,12,0,4,0,8,11,9,5,11,5,19,11,19,7,19,5,14,19,14,4,19,4,17,1,12,14,1,14,5,1,5,9];super(o,r,e,t),this.type="DodecahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new tu(e.radius,e.detail)}}const Nr=new L,Ur=new L,uc=new L,Br=new Tn;class Lh extends At{constructor(e=null,t=1){if(super(),this.type="EdgesGeometry",this.parameters={geometry:e,thresholdAngle:t},e!==null){const s=Math.pow(10,4),o=Math.cos(Bs*t),r=e.getIndex(),a=e.getAttribute("position"),c=r?r.count:a.count,l=[0,0,0],u=["a","b","c"],d=new Array(3),h={},f=[];for(let p=0;p<c;p+=3){r?(l[0]=r.getX(p),l[1]=r.getX(p+1),l[2]=r.getX(p+2)):(l[0]=p,l[1]=p+1,l[2]=p+2);const{a:y,b:g,c:m}=Br;if(y.fromBufferAttribute(a,l[0]),g.fromBufferAttribute(a,l[1]),m.fromBufferAttribute(a,l[2]),Br.getNormal(uc),d[0]=`${Math.round(y.x*s)},${Math.round(y.y*s)},${Math.round(y.z*s)}`,d[1]=`${Math.round(g.x*s)},${Math.round(g.y*s)},${Math.round(g.z*s)}`,d[2]=`${Math.round(m.x*s)},${Math.round(m.y*s)},${Math.round(m.z*s)}`,!(d[0]===d[1]||d[1]===d[2]||d[2]===d[0]))for(let _=0;_<3;_++){const b=(_+1)%3,v=d[_],w=d[b],x=Br[u[_]],E=Br[u[b]],A=`${v}_${w}`,S=`${w}_${v}`;S in h&&h[S]?(uc.dot(h[S].normal)<=o&&(f.push(x.x,x.y,x.z),f.push(E.x,E.y,E.z)),h[S]=null):A in h||(h[A]={index0:l[_],index1:l[b],normal:uc.clone()})}}for(const p in h)if(h[p]){const{index0:y,index1:g}=h[p];Nr.fromBufferAttribute(a,y),Ur.fromBufferAttribute(a,g),f.push(Nr.x,Nr.y,Nr.z),f.push(Ur.x,Ur.y,Ur.z)}this.setAttribute("position",new tt(f,3))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}}class jo extends vl{constructor(e){super(e),this.uuid=Xn(),this.type="Shape",this.holes=[]}getPointsHoles(e){const t=[];for(let i=0,s=this.holes.length;i<s;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){const s=e.holes[t];this.holes.push(s.clone())}return this}toJSON(){const e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){const s=this.holes[t];e.holes.push(s.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){const s=e.holes[t];this.holes.push(new vl().fromJSON(s))}return this}}function Cx(n,e,t=2){const i=e&&e.length,s=i?e[0]*t:n.length;let o=gp(n,0,s,t,!0);const r=[];if(!o||o.next===o.prev)return r;let a,c,l;if(i&&(o=Dx(n,e,o,t)),n.length>80*t){a=1/0,c=1/0;let u=-1/0,d=-1/0;for(let h=t;h<s;h+=t){const f=n[h],p=n[h+1];f<a&&(a=f),p<c&&(c=p),f>u&&(u=f),p>d&&(d=p)}l=Math.max(u-a,d-c),l=l!==0?32767/l:0}return Ho(o,r,t,a,c,l,0),r}function gp(n,e,t,i,s){let o;if(s===Wx(n,e,t,i)>0)for(let r=e;r<t;r+=i)o=Ih(r/i|0,n[r],n[r+1],o);else for(let r=t-i;r>=e;r-=i)o=Ih(r/i|0,n[r],n[r+1],o);return o&&js(o,o.next)&&(Vo(o),o=o.next),o}function ss(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(js(t,t.next)||Dt(t.prev,t,t.next)===0)){if(Vo(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function Ho(n,e,t,i,s,o,r){if(!n)return;!r&&o&&Ox(n,i,s,o);let a=n;for(;n.prev!==n.next;){const c=n.prev,l=n.next;if(o?Rx(n,i,s,o):Px(n)){e.push(c.i,n.i,l.i),Vo(n),n=l.next,a=l.next;continue}if(n=l,n===a){r?r===1?(n=Lx(ss(n),e),Ho(n,e,t,i,s,o,2)):r===2&&Ix(n,e,t,i,s,o):Ho(ss(n),e,t,i,s,o,1);break}}}function Px(n){const e=n.prev,t=n,i=n.next;if(Dt(e,t,i)>=0)return!1;const s=e.x,o=t.x,r=i.x,a=e.y,c=t.y,l=i.y,u=Math.min(s,o,r),d=Math.min(a,c,l),h=Math.max(s,o,r),f=Math.max(a,c,l);let p=i.next;for(;p!==e;){if(p.x>=u&&p.x<=h&&p.y>=d&&p.y<=f&&Mo(s,a,o,c,r,l,p.x,p.y)&&Dt(p.prev,p,p.next)>=0)return!1;p=p.next}return!0}function Rx(n,e,t,i){const s=n.prev,o=n,r=n.next;if(Dt(s,o,r)>=0)return!1;const a=s.x,c=o.x,l=r.x,u=s.y,d=o.y,h=r.y,f=Math.min(a,c,l),p=Math.min(u,d,h),y=Math.max(a,c,l),g=Math.max(u,d,h),m=yl(f,p,e,t,i),_=yl(y,g,e,t,i);let b=n.prevZ,v=n.nextZ;for(;b&&b.z>=m&&v&&v.z<=_;){if(b.x>=f&&b.x<=y&&b.y>=p&&b.y<=g&&b!==s&&b!==r&&Mo(a,u,c,d,l,h,b.x,b.y)&&Dt(b.prev,b,b.next)>=0||(b=b.prevZ,v.x>=f&&v.x<=y&&v.y>=p&&v.y<=g&&v!==s&&v!==r&&Mo(a,u,c,d,l,h,v.x,v.y)&&Dt(v.prev,v,v.next)>=0))return!1;v=v.nextZ}for(;b&&b.z>=m;){if(b.x>=f&&b.x<=y&&b.y>=p&&b.y<=g&&b!==s&&b!==r&&Mo(a,u,c,d,l,h,b.x,b.y)&&Dt(b.prev,b,b.next)>=0)return!1;b=b.prevZ}for(;v&&v.z<=_;){if(v.x>=f&&v.x<=y&&v.y>=p&&v.y<=g&&v!==s&&v!==r&&Mo(a,u,c,d,l,h,v.x,v.y)&&Dt(v.prev,v,v.next)>=0)return!1;v=v.nextZ}return!0}function Lx(n,e){let t=n;do{const i=t.prev,s=t.next.next;!js(i,s)&&yp(i,t,t.next,s)&&Go(i,s)&&Go(s,i)&&(e.push(i.i,t.i,s.i),Vo(t),Vo(t.next),t=n=s),t=t.next}while(t!==n);return ss(t)}function Ix(n,e,t,i,s,o){let r=n;do{let a=r.next.next;for(;a!==r.prev;){if(r.i!==a.i&&Hx(r,a)){let c=_p(r,a);r=ss(r,r.next),c=ss(c,c.next),Ho(r,e,t,i,s,o,0),Ho(c,e,t,i,s,o,0);return}a=a.next}r=r.next}while(r!==n)}function Dx(n,e,t,i){const s=[];for(let o=0,r=e.length;o<r;o++){const a=e[o]*i,c=o<r-1?e[o+1]*i:n.length,l=gp(n,a,c,i,!1);l===l.next&&(l.steiner=!0),s.push(Fx(l))}s.sort(kx);for(let o=0;o<s.length;o++)t=Nx(s[o],t);return t}function kx(n,e){let t=n.x-e.x;if(t===0&&(t=n.y-e.y,t===0)){const i=(n.next.y-n.y)/(n.next.x-n.x),s=(e.next.y-e.y)/(e.next.x-e.x);t=i-s}return t}function Nx(n,e){const t=Ux(n,e);if(!t)return e;const i=_p(t,n);return ss(i,i.next),ss(t,t.next)}function Ux(n,e){let t=e;const i=n.x,s=n.y;let o=-1/0,r;if(js(n,t))return t;do{if(js(n,t.next))return t.next;if(s<=t.y&&s>=t.next.y&&t.next.y!==t.y){const d=t.x+(s-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(d<=i&&d>o&&(o=d,r=t.x<t.next.x?t:t.next,d===i))return r}t=t.next}while(t!==e);if(!r)return null;const a=r,c=r.x,l=r.y;let u=1/0;t=r;do{if(i>=t.x&&t.x>=c&&i!==t.x&&vp(s<l?i:o,s,c,l,s<l?o:i,s,t.x,t.y)){const d=Math.abs(s-t.y)/(i-t.x);Go(t,n)&&(d<u||d===u&&(t.x>r.x||t.x===r.x&&Bx(r,t)))&&(r=t,u=d)}t=t.next}while(t!==a);return r}function Bx(n,e){return Dt(n.prev,n,e.prev)<0&&Dt(e.next,n,n.next)<0}function Ox(n,e,t,i){let s=n;do s.z===0&&(s.z=yl(s.x,s.y,e,t,i)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==n);s.prevZ.nextZ=null,s.prevZ=null,zx(s)}function zx(n){let e,t=1;do{let i=n,s;n=null;let o=null;for(e=0;i;){e++;let r=i,a=0;for(let l=0;l<t&&(a++,r=r.nextZ,!!r);l++);let c=t;for(;a>0||c>0&&r;)a!==0&&(c===0||!r||i.z<=r.z)?(s=i,i=i.nextZ,a--):(s=r,r=r.nextZ,c--),o?o.nextZ=s:n=s,s.prevZ=o,o=s;i=r}o.nextZ=null,t*=2}while(e>1);return n}function yl(n,e,t,i,s){return n=(n-t)*s|0,e=(e-i)*s|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function Fx(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function vp(n,e,t,i,s,o,r,a){return(s-r)*(e-a)>=(n-r)*(o-a)&&(n-r)*(i-a)>=(t-r)*(e-a)&&(t-r)*(o-a)>=(s-r)*(i-a)}function Mo(n,e,t,i,s,o,r,a){return!(n===r&&e===a)&&vp(n,e,t,i,s,o,r,a)}function Hx(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!Gx(n,e)&&(Go(n,e)&&Go(e,n)&&Vx(n,e)&&(Dt(n.prev,n,e.prev)||Dt(n,e.prev,e))||js(n,e)&&Dt(n.prev,n,n.next)>0&&Dt(e.prev,e,e.next)>0)}function Dt(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function js(n,e){return n.x===e.x&&n.y===e.y}function yp(n,e,t,i){const s=zr(Dt(n,e,t)),o=zr(Dt(n,e,i)),r=zr(Dt(t,i,n)),a=zr(Dt(t,i,e));return!!(s!==o&&r!==a||s===0&&Or(n,t,e)||o===0&&Or(n,i,e)||r===0&&Or(t,n,i)||a===0&&Or(t,e,i))}function Or(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function zr(n){return n>0?1:n<0?-1:0}function Gx(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&yp(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function Go(n,e){return Dt(n.prev,n,n.next)<0?Dt(n,e,n.next)>=0&&Dt(n,n.prev,e)>=0:Dt(n,e,n.prev)<0||Dt(n,n.next,e)<0}function Vx(n,e){let t=n,i=!1;const s=(n.x+e.x)/2,o=(n.y+e.y)/2;do t.y>o!=t.next.y>o&&t.next.y!==t.y&&s<(t.next.x-t.x)*(o-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function _p(n,e){const t=_l(n.i,n.x,n.y),i=_l(e.i,e.x,e.y),s=n.next,o=e.prev;return n.next=e,e.prev=n,t.next=s,s.prev=t,i.next=t,t.prev=i,o.next=i,i.prev=o,i}function Ih(n,e,t,i){const s=_l(n,e,t);return i?(s.next=i.next,s.prev=i,i.next.prev=s,i.next=s):(s.prev=s,s.next=s),s}function Vo(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function _l(n,e,t){return{i:n,x:e,y:t,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function Wx(n,e,t,i){let s=0;for(let o=e,r=t-i;o<t;o+=i)s+=(n[r]-n[o])*(n[o+1]+n[r+1]),r=o;return s}class $x{static triangulate(e,t,i=2){return Cx(e,t,i)}}class Li{static area(e){const t=e.length;let i=0;for(let s=t-1,o=0;o<t;s=o++)i+=e[s].x*e[o].y-e[o].x*e[s].y;return i*.5}static isClockWise(e){return Li.area(e)<0}static triangulateShape(e,t){const i=[],s=[],o=[];Dh(e),kh(i,e);let r=e.length;t.forEach(Dh);for(let c=0;c<t.length;c++)s.push(r),r+=t[c].length,kh(i,t[c]);const a=$x.triangulate(i,s);for(let c=0;c<a.length;c+=3)o.push(a.slice(c,c+3));return o}}function Dh(n){const e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function kh(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}class wa extends At{constructor(e=new jo([new he(.5,.5),new he(-.5,.5),new he(-.5,-.5),new he(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];const i=this,s=[],o=[];for(let a=0,c=e.length;a<c;a++){const l=e[a];r(l)}this.setAttribute("position",new tt(s,3)),this.setAttribute("uv",new tt(o,2)),this.computeVertexNormals();function r(a){const c=[],l=t.curveSegments!==void 0?t.curveSegments:12,u=t.steps!==void 0?t.steps:1,d=t.depth!==void 0?t.depth:1;let h=t.bevelEnabled!==void 0?t.bevelEnabled:!0,f=t.bevelThickness!==void 0?t.bevelThickness:.2,p=t.bevelSize!==void 0?t.bevelSize:f-.1,y=t.bevelOffset!==void 0?t.bevelOffset:0,g=t.bevelSegments!==void 0?t.bevelSegments:3;const m=t.extrudePath,_=t.UVGenerator!==void 0?t.UVGenerator:Zx;let b,v=!1,w,x,E,A;m&&(b=m.getSpacedPoints(u),v=!0,h=!1,w=m.computeFrenetFrames(u,!1),x=new L,E=new L,A=new L),h||(g=0,f=0,p=0,y=0);const S=a.extractPoints(l);let M=S.shape;const R=S.holes;if(!Li.isClockWise(M)){M=M.reverse();for(let se=0,re=R.length;se<re;se++){const Q=R[se];Li.isClockWise(Q)&&(R[se]=Q.reverse())}}function k(se){const Q=10000000000000001e-36;let ye=se[0];for(let ne=1;ne<=se.length;ne++){const P=ne%se.length,T=se[P],F=T.x-ye.x,J=T.y-ye.y,te=F*F+J*J,j=Math.max(Math.abs(T.x),Math.abs(T.y),Math.abs(ye.x),Math.abs(ye.y)),Re=Q*j*j;if(te<=Re){se.splice(P,1),ne--;continue}ye=T}}k(M),R.forEach(k);const V=R.length,$=M;for(let se=0;se<V;se++){const re=R[se];M=M.concat(re)}function z(se,re,Q){return re||console.error("THREE.ExtrudeGeometry: vec does not exist"),se.clone().addScaledVector(re,Q)}const O=M.length;function W(se,re,Q){let ye,ne,P;const T=se.x-re.x,F=se.y-re.y,J=Q.x-se.x,te=Q.y-se.y,j=T*T+F*F,Re=T*te-F*J;if(Math.abs(Re)>Number.EPSILON){const me=Math.sqrt(j),Ae=Math.sqrt(J*J+te*te),ct=re.x-F/me,fe=re.y+T/me,Pe=Q.x-te/Ae,Ge=Q.y+J/Ae,Ve=((Pe-ct)*te-(Ge-fe)*J)/(T*te-F*J);ye=ct+T*Ve-se.x,ne=fe+F*Ve-se.y;const Ce=ye*ye+ne*ne;if(Ce<=2)return new he(ye,ne);P=Math.sqrt(Ce/2)}else{let me=!1;T>Number.EPSILON?J>Number.EPSILON&&(me=!0):T<-Number.EPSILON?J<-Number.EPSILON&&(me=!0):Math.sign(F)===Math.sign(te)&&(me=!0),me?(ye=-F,ne=T,P=Math.sqrt(j)):(ye=T,ne=F,P=Math.sqrt(j/2))}return new he(ye/P,ne/P)}const le=[];for(let se=0,re=$.length,Q=re-1,ye=se+1;se<re;se++,Q++,ye++)Q===re&&(Q=0),ye===re&&(ye=0),le[se]=W($[se],$[Q],$[ye]);const ae=[];let ge,Fe=le.concat();for(let se=0,re=V;se<re;se++){const Q=R[se];ge=[];for(let ye=0,ne=Q.length,P=ne-1,T=ye+1;ye<ne;ye++,P++,T++)P===ne&&(P=0),T===ne&&(T=0),ge[ye]=W(Q[ye],Q[P],Q[T]);ae.push(ge),Fe=Fe.concat(ge)}const je=[],ee=[];for(let se=0;se<g;se++){const re=se/g,Q=f*Math.cos(re*Math.PI/2),ye=p*Math.sin(re*Math.PI/2)+y;for(let ne=0,P=$.length;ne<P;ne++){const T=z($[ne],le[ne],ye);rt(T.x,T.y,-Q),re==0&&je.push(T)}for(let ne=0,P=V;ne<P;ne++){const T=R[ne];ge=ae[ne];const F=[];for(let J=0,te=T.length;J<te;J++){const j=z(T[J],ge[J],ye);rt(j.x,j.y,-Q),re==0&&F.push(j)}re==0&&ee.push(F)}}const ue=Li.triangulateShape(je,ee),Ee=ue.length,ve=p+y;for(let se=0;se<O;se++){const re=h?z(M[se],Fe[se],ve):M[se];v?(E.copy(w.normals[0]).multiplyScalar(re.x),x.copy(w.binormals[0]).multiplyScalar(re.y),A.copy(b[0]).add(E).add(x),rt(A.x,A.y,A.z)):rt(re.x,re.y,0)}for(let se=1;se<=u;se++)for(let re=0;re<O;re++){const Q=h?z(M[re],Fe[re],ve):M[re];v?(E.copy(w.normals[se]).multiplyScalar(Q.x),x.copy(w.binormals[se]).multiplyScalar(Q.y),A.copy(b[se]).add(E).add(x),rt(A.x,A.y,A.z)):rt(Q.x,Q.y,d/u*se)}for(let se=g-1;se>=0;se--){const re=se/g,Q=f*Math.cos(re*Math.PI/2),ye=p*Math.sin(re*Math.PI/2)+y;for(let ne=0,P=$.length;ne<P;ne++){const T=z($[ne],le[ne],ye);rt(T.x,T.y,d+Q)}for(let ne=0,P=R.length;ne<P;ne++){const T=R[ne];ge=ae[ne];for(let F=0,J=T.length;F<J;F++){const te=z(T[F],ge[F],ye);v?rt(te.x,te.y+b[u-1].y,b[u-1].x+Q):rt(te.x,te.y,d+Q)}}}Ie(),nt();function Ie(){const se=s.length/3;if(h){let re=0,Q=O*re;for(let ye=0;ye<Ee;ye++){const ne=ue[ye];mt(ne[2]+Q,ne[1]+Q,ne[0]+Q)}re=u+g*2,Q=O*re;for(let ye=0;ye<Ee;ye++){const ne=ue[ye];mt(ne[0]+Q,ne[1]+Q,ne[2]+Q)}}else{for(let re=0;re<Ee;re++){const Q=ue[re];mt(Q[2],Q[1],Q[0])}for(let re=0;re<Ee;re++){const Q=ue[re];mt(Q[0]+O*u,Q[1]+O*u,Q[2]+O*u)}}i.addGroup(se,s.length/3-se,0)}function nt(){const se=s.length/3;let re=0;He($,re),re+=$.length;for(let Q=0,ye=R.length;Q<ye;Q++){const ne=R[Q];He(ne,re),re+=ne.length}i.addGroup(se,s.length/3-se,1)}function He(se,re){let Q=se.length;for(;--Q>=0;){const ye=Q;let ne=Q-1;ne<0&&(ne=se.length-1);for(let P=0,T=u+g*2;P<T;P++){const F=O*P,J=O*(P+1),te=re+ye+F,j=re+ne+F,Re=re+ne+J,me=re+ye+J;at(te,j,Re,me)}}}function rt(se,re,Q){c.push(se),c.push(re),c.push(Q)}function mt(se,re,Q){D(se),D(re),D(Q);const ye=s.length/3,ne=_.generateTopUV(i,s,ye-3,ye-2,ye-1);Tt(ne[0]),Tt(ne[1]),Tt(ne[2])}function at(se,re,Q,ye){D(se),D(re),D(ye),D(re),D(Q),D(ye);const ne=s.length/3,P=_.generateSideWallUV(i,s,ne-6,ne-3,ne-2,ne-1);Tt(P[0]),Tt(P[1]),Tt(P[3]),Tt(P[1]),Tt(P[2]),Tt(P[3])}function D(se){s.push(c[se*3+0]),s.push(c[se*3+1]),s.push(c[se*3+2])}function Tt(se){o.push(se.x),o.push(se.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){const e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return Xx(t,i,e)}static fromJSON(e,t){const i=[];for(let o=0,r=e.shapes.length;o<r;o++){const a=t[e.shapes[o]];i.push(a)}const s=e.options.extrudePath;return s!==void 0&&(e.options.extrudePath=new va[s.type]().fromJSON(s)),new wa(i,e.options)}}const Zx={generateTopUV:function(n,e,t,i,s){const o=e[t*3],r=e[t*3+1],a=e[i*3],c=e[i*3+1],l=e[s*3],u=e[s*3+1];return[new he(o,r),new he(a,c),new he(l,u)]},generateSideWallUV:function(n,e,t,i,s,o){const r=e[t*3],a=e[t*3+1],c=e[t*3+2],l=e[i*3],u=e[i*3+1],d=e[i*3+2],h=e[s*3],f=e[s*3+1],p=e[s*3+2],y=e[o*3],g=e[o*3+1],m=e[o*3+2];return Math.abs(a-u)<Math.abs(r-l)?[new he(r,1-c),new he(l,1-d),new he(h,1-p),new he(y,1-m)]:[new he(a,1-c),new he(u,1-d),new he(f,1-p),new he(g,1-m)]}};function Xx(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,s=n.length;i<s;i++){const o=n[i];t.shapes.push(o.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}class nu extends Ta{constructor(e=1,t=0){const i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],s=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,s,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new nu(e.radius,e.detail)}}class hn extends At{constructor(e=1,t=1,i=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:s};const o=e/2,r=t/2,a=Math.floor(i),c=Math.floor(s),l=a+1,u=c+1,d=e/a,h=t/c,f=[],p=[],y=[],g=[];for(let m=0;m<u;m++){const _=m*h-r;for(let b=0;b<l;b++){const v=b*d-o;p.push(v,-_,0),y.push(0,0,1),g.push(b/a),g.push(1-m/c)}}for(let m=0;m<c;m++)for(let _=0;_<a;_++){const b=_+l*m,v=_+l*(m+1),w=_+1+l*(m+1),x=_+1+l*m;f.push(b,v,x),f.push(v,w,x)}this.setIndex(f),this.setAttribute("position",new tt(p,3)),this.setAttribute("normal",new tt(y,3)),this.setAttribute("uv",new tt(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new hn(e.width,e.height,e.widthSegments,e.heightSegments)}}class Bn extends At{constructor(e=.5,t=1,i=32,s=1,o=0,r=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:s,thetaStart:o,thetaLength:r},i=Math.max(3,i),s=Math.max(1,s);const a=[],c=[],l=[],u=[];let d=e;const h=(t-e)/s,f=new L,p=new he;for(let y=0;y<=s;y++){for(let g=0;g<=i;g++){const m=o+g/i*r;f.x=d*Math.cos(m),f.y=d*Math.sin(m),c.push(f.x,f.y,f.z),l.push(0,0,1),p.x=(f.x/t+1)/2,p.y=(f.y/t+1)/2,u.push(p.x,p.y)}d+=h}for(let y=0;y<s;y++){const g=y*(i+1);for(let m=0;m<i;m++){const _=m+g,b=_,v=_+i+1,w=_+i+2,x=_+1;a.push(b,v,x),a.push(v,w,x)}}this.setIndex(a),this.setAttribute("position",new tt(c,3)),this.setAttribute("normal",new tt(l,3)),this.setAttribute("uv",new tt(u,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Bn(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}}class iu extends At{constructor(e=new jo([new he(0,.5),new he(-.5,-.5),new he(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};const i=[],s=[],o=[],r=[];let a=0,c=0;if(Array.isArray(e)===!1)l(e);else for(let u=0;u<e.length;u++)l(e[u]),this.addGroup(a,c,u),a+=c,c=0;this.setIndex(i),this.setAttribute("position",new tt(s,3)),this.setAttribute("normal",new tt(o,3)),this.setAttribute("uv",new tt(r,2));function l(u){const d=s.length/3,h=u.extractPoints(t);let f=h.shape;const p=h.holes;Li.isClockWise(f)===!1&&(f=f.reverse());for(let g=0,m=p.length;g<m;g++){const _=p[g];Li.isClockWise(_)===!0&&(p[g]=_.reverse())}const y=Li.triangulateShape(f,p);for(let g=0,m=p.length;g<m;g++){const _=p[g];f=f.concat(_)}for(let g=0,m=f.length;g<m;g++){const _=f[g];s.push(_.x,_.y,0),o.push(0,0,1),r.push(_.x,_.y)}for(let g=0,m=y.length;g<m;g++){const _=y[g],b=_[0]+d,v=_[1]+d,w=_[2]+d;i.push(b,v,w),c+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){const e=super.toJSON(),t=this.parameters.shapes;return qx(t,e)}static fromJSON(e,t){const i=[];for(let s=0,o=e.shapes.length;s<o;s++){const r=t[e.shapes[s]];i.push(r)}return new iu(i,e.curveSegments)}}function qx(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){const s=n[t];e.shapes.push(s.uuid)}else e.shapes.push(n.uuid);return e}class Ye extends At{constructor(e=1,t=32,i=16,s=0,o=Math.PI*2,r=0,a=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:s,phiLength:o,thetaStart:r,thetaLength:a},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));const c=Math.min(r+a,Math.PI);let l=0;const u=[],d=new L,h=new L,f=[],p=[],y=[],g=[];for(let m=0;m<=i;m++){const _=[],b=m/i;let v=0;m===0&&r===0?v=.5/t:m===i&&c===Math.PI&&(v=-.5/t);for(let w=0;w<=t;w++){const x=w/t;d.x=-e*Math.cos(s+x*o)*Math.sin(r+b*a),d.y=e*Math.cos(r+b*a),d.z=e*Math.sin(s+x*o)*Math.sin(r+b*a),p.push(d.x,d.y,d.z),h.copy(d).normalize(),y.push(h.x,h.y,h.z),g.push(x+v,1-b),_.push(l++)}u.push(_)}for(let m=0;m<i;m++)for(let _=0;_<t;_++){const b=u[m][_+1],v=u[m][_],w=u[m+1][_],x=u[m+1][_+1];(m!==0||r>0)&&f.push(b,v,x),(m!==i-1||c<Math.PI)&&f.push(v,w,x)}this.setIndex(f),this.setAttribute("position",new tt(p,3)),this.setAttribute("normal",new tt(y,3)),this.setAttribute("uv",new tt(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new Ye(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}}class li extends At{constructor(e=1,t=.4,i=12,s=48,o=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:s,arc:o},i=Math.floor(i),s=Math.floor(s);const r=[],a=[],c=[],l=[],u=new L,d=new L,h=new L;for(let f=0;f<=i;f++)for(let p=0;p<=s;p++){const y=p/s*o,g=f/i*Math.PI*2;d.x=(e+t*Math.cos(g))*Math.cos(y),d.y=(e+t*Math.cos(g))*Math.sin(y),d.z=t*Math.sin(g),a.push(d.x,d.y,d.z),u.x=e*Math.cos(y),u.y=e*Math.sin(y),h.subVectors(d,u).normalize(),c.push(h.x,h.y,h.z),l.push(p/s),l.push(f/i)}for(let f=1;f<=i;f++)for(let p=1;p<=s;p++){const y=(s+1)*f+p-1,g=(s+1)*(f-1)+p-1,m=(s+1)*(f-1)+p,_=(s+1)*f+p;r.push(y,g,_),r.push(g,m,_)}this.setIndex(r),this.setAttribute("position",new tt(a,3)),this.setAttribute("normal",new tt(c,3)),this.setAttribute("uv",new tt(l,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new li(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc)}}class Ki extends At{constructor(e=new pp(new L(-1,-1,0),new L(-1,1,0),new L(1,1,0)),t=64,i=1,s=8,o=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:s,closed:o};const r=e.computeFrenetFrames(t,o);this.tangents=r.tangents,this.normals=r.normals,this.binormals=r.binormals;const a=new L,c=new L,l=new he;let u=new L;const d=[],h=[],f=[],p=[];y(),this.setIndex(p),this.setAttribute("position",new tt(d,3)),this.setAttribute("normal",new tt(h,3)),this.setAttribute("uv",new tt(f,2));function y(){for(let b=0;b<t;b++)g(b);g(o===!1?t:0),_(),m()}function g(b){u=e.getPointAt(b/t,u);const v=r.normals[b],w=r.binormals[b];for(let x=0;x<=s;x++){const E=x/s*Math.PI*2,A=Math.sin(E),S=-Math.cos(E);c.x=S*v.x+A*w.x,c.y=S*v.y+A*w.y,c.z=S*v.z+A*w.z,c.normalize(),h.push(c.x,c.y,c.z),a.x=u.x+i*c.x,a.y=u.y+i*c.y,a.z=u.z+i*c.z,d.push(a.x,a.y,a.z)}}function m(){for(let b=1;b<=t;b++)for(let v=1;v<=s;v++){const w=(s+1)*(b-1)+(v-1),x=(s+1)*b+(v-1),E=(s+1)*b+v,A=(s+1)*(b-1)+v;p.push(w,x,A),p.push(x,E,A)}}function _(){for(let b=0;b<=t;b++)for(let v=0;v<=s;v++)l.x=b/t,l.y=v/s,f.push(l.x,l.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){const e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new Ki(new va[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}}class we extends os{constructor(e){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new Ze(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new Ze(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=Jf,this.normalScale=new he(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Yn,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.defines={STANDARD:""},this.color.copy(e.color),this.roughness=e.roughness,this.metalness=e.metalness,this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.emissive.copy(e.emissive),this.emissiveMap=e.emissiveMap,this.emissiveIntensity=e.emissiveIntensity,this.bumpMap=e.bumpMap,this.bumpScale=e.bumpScale,this.normalMap=e.normalMap,this.normalMapType=e.normalMapType,this.normalScale.copy(e.normalScale),this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.roughnessMap=e.roughnessMap,this.metalnessMap=e.metalnessMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.envMapIntensity=e.envMapIntensity,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.flatShading=e.flatShading,this.fog=e.fog,this}}class jx extends os{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=ub,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}}class Yx extends os{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}}class Jx extends Ji{constructor(e){super(),this.isLineDashedMaterial=!0,this.type="LineDashedMaterial",this.scale=1,this.dashSize=3,this.gapSize=1,this.setValues(e)}copy(e){return super.copy(e),this.scale=e.scale,this.dashSize=e.dashSize,this.gapSize=e.gapSize,this}}class bp extends Vt{constructor(e,t=1){super(),this.isLight=!0,this.type="Light",this.color=new Ze(e),this.intensity=t}dispose(){}copy(e,t){return super.copy(e,t),this.color.copy(e.color),this.intensity=e.intensity,this}toJSON(e){const t=super.toJSON(e);return t.object.color=this.color.getHex(),t.object.intensity=this.intensity,this.groundColor!==void 0&&(t.object.groundColor=this.groundColor.getHex()),this.distance!==void 0&&(t.object.distance=this.distance),this.angle!==void 0&&(t.object.angle=this.angle),this.decay!==void 0&&(t.object.decay=this.decay),this.penumbra!==void 0&&(t.object.penumbra=this.penumbra),this.shadow!==void 0&&(t.object.shadow=this.shadow.toJSON()),this.target!==void 0&&(t.object.target=this.target.uuid),t}}class Kx extends bp{constructor(e,t,i){super(e,i),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(Vt.DEFAULT_UP),this.updateMatrix(),this.groundColor=new Ze(t)}copy(e,t){return super.copy(e,t),this.groundColor.copy(e.groundColor),this}}const hc=new Mt,Nh=new L,Uh=new L;class Qx{constructor(e){this.camera=e,this.intensity=1,this.bias=0,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new he(512,512),this.map=null,this.mapPass=null,this.matrix=new Mt,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new Kl,this._frameExtents=new he(1,1),this._viewportCount=1,this._viewports=[new Ot(0,0,1,1)]}getViewportCount(){return this._viewportCount}getFrustum(){return this._frustum}updateMatrices(e){const t=this.camera,i=this.matrix;Nh.setFromMatrixPosition(e.matrixWorld),t.position.copy(Nh),Uh.setFromMatrixPosition(e.target.matrixWorld),t.lookAt(Uh),t.updateMatrixWorld(),hc.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),this._frustum.setFromProjectionMatrix(hc),i.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),i.multiply(hc)}getViewport(e){return this._viewports[e]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(e){return this.camera=e.camera.clone(),this.intensity=e.intensity,this.bias=e.bias,this.radius=e.radius,this.mapSize.copy(e.mapSize),this}clone(){return new this.constructor().copy(this)}toJSON(){const e={};return this.intensity!==1&&(e.intensity=this.intensity),this.bias!==0&&(e.bias=this.bias),this.normalBias!==0&&(e.normalBias=this.normalBias),this.radius!==1&&(e.radius=this.radius),(this.mapSize.x!==512||this.mapSize.y!==512)&&(e.mapSize=this.mapSize.toArray()),e.camera=this.camera.toJSON(!1).object,delete e.camera.matrix,e}}class xp extends op{constructor(e=-1,t=1,i=1,s=-1,o=.1,r=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=s,this.near=o,this.far=r,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,s,o,r){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=s,this.view.width=o,this.view.height=r,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){const e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,s=(this.top+this.bottom)/2;let o=i-e,r=i+e,a=s+t,c=s-t;if(this.view!==null&&this.view.enabled){const l=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;o+=l*this.view.offsetX,r=o+l*this.view.width,a-=u*this.view.offsetY,c=a-u*this.view.height}this.projectionMatrix.makeOrthographic(o,r,a,c,this.near,this.far,this.coordinateSystem),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){const t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}}class eS extends Qx{constructor(){super(new xp(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}}class tS extends bp{constructor(e,t){super(e,t),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(Vt.DEFAULT_UP),this.updateMatrix(),this.target=new Vt,this.shadow=new eS}dispose(){this.shadow.dispose()}copy(e){return super.copy(e),this.target=e.target.clone(),this.shadow=e.shadow.clone(),this}}class nS extends Pn{constructor(e=[]){super(),this.isArrayCamera=!0,this.cameras=e,this.index=0}}const Bh=new Mt;class iS{constructor(e,t,i=0,s=1/0){this.ray=new jl(e,t),this.near=i,this.far=s,this.camera=null,this.layers=new Yl,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(e,t){this.ray.set(e,t)}setFromCamera(e,t){t.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(e.x,e.y,.5).unproject(t).sub(this.ray.origin).normalize(),this.camera=t):t.isOrthographicCamera?(this.ray.origin.set(e.x,e.y,(t.near+t.far)/(t.near-t.far)).unproject(t),this.ray.direction.set(0,0,-1).transformDirection(t.matrixWorld),this.camera=t):console.error("THREE.Raycaster: Unsupported camera type: "+t.type)}setFromXRController(e){return Bh.identity().extractRotation(e.matrixWorld),this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Bh),this}intersectObject(e,t=!0,i=[]){return bl(e,this,i,t),i.sort(Oh),i}intersectObjects(e,t=!0,i=[]){for(let s=0,o=e.length;s<o;s++)bl(e[s],this,i,t);return i.sort(Oh),i}}function Oh(n,e){return n.distance-e.distance}function bl(n,e,t,i){let s=!0;if(n.layers.test(e.layers)&&n.raycast(e,t)===!1&&(s=!1),s===!0&&i===!0){const o=n.children;for(let r=0,a=o.length;r<a;r++)bl(o[r],e,t,!0)}}function zh(n,e,t,i){const s=sS(i);switch(t){case Wf:return n*e;case Zf:return n*e;case Xf:return n*e*2;case qf:return n*e/s.components*s.byteLength;case Wl:return n*e/s.components*s.byteLength;case jf:return n*e*2/s.components*s.byteLength;case $l:return n*e*2/s.components*s.byteLength;case $f:return n*e*3/s.components*s.byteLength;case Fn:return n*e*4/s.components*s.byteLength;case Zl:return n*e*4/s.components*s.byteLength;case qr:case jr:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Yr:case Jr:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case $c:case Xc:return Math.max(n,16)*Math.max(e,8)/4;case Wc:case Zc:return Math.max(n,8)*Math.max(e,8)/2;case qc:case jc:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case Yc:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Jc:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case Kc:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case Qc:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case el:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case tl:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case nl:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case il:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case sl:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case ol:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case rl:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case al:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case cl:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case ll:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case ul:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case Kr:case hl:case dl:return Math.ceil(n/4)*Math.ceil(e/4)*16;case Yf:case fl:return Math.ceil(n/4)*Math.ceil(e/4)*8;case pl:case ml:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function sS(n){switch(n){case di:case Hf:return{byteLength:1,components:1};case No:case Gf:case $o:return{byteLength:2,components:1};case Gl:case Vl:return{byteLength:2,components:4};case ts:case Hl:case ai:return{byteLength:4,components:1};case Vf:return{byteLength:4,components:3}}throw new Error(`Unknown texture type ${n}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:zl}}));typeof window<"u"&&(window.__THREE__?console.warn("WARNING: Multiple instances of Three.js being imported."):window.__THREE__=zl);/**
 * @license
 * Copyright 2010-2025 Three.js Authors
 * SPDX-License-Identifier: MIT
 */function Sp(){let n=null,e=!1,t=null,i=null;function s(o,r){t(o,r),i=n.requestAnimationFrame(s)}return{start:function(){e!==!0&&t!==null&&(i=n.requestAnimationFrame(s),e=!0)},stop:function(){n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(o){t=o},setContext:function(o){n=o}}}function oS(n){const e=new WeakMap;function t(a,c){const l=a.array,u=a.usage,d=l.byteLength,h=n.createBuffer();n.bindBuffer(c,h),n.bufferData(c,l,u),a.onUploadCallback();let f;if(l instanceof Float32Array)f=n.FLOAT;else if(l instanceof Uint16Array)a.isFloat16BufferAttribute?f=n.HALF_FLOAT:f=n.UNSIGNED_SHORT;else if(l instanceof Int16Array)f=n.SHORT;else if(l instanceof Uint32Array)f=n.UNSIGNED_INT;else if(l instanceof Int32Array)f=n.INT;else if(l instanceof Int8Array)f=n.BYTE;else if(l instanceof Uint8Array)f=n.UNSIGNED_BYTE;else if(l instanceof Uint8ClampedArray)f=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+l);return{buffer:h,type:f,bytesPerElement:l.BYTES_PER_ELEMENT,version:a.version,size:d}}function i(a,c,l){const u=c.array,d=c.updateRanges;if(n.bindBuffer(l,a),d.length===0)n.bufferSubData(l,0,u);else{d.sort((f,p)=>f.start-p.start);let h=0;for(let f=1;f<d.length;f++){const p=d[h],y=d[f];y.start<=p.start+p.count+1?p.count=Math.max(p.count,y.start+y.count-p.start):(++h,d[h]=y)}d.length=h+1;for(let f=0,p=d.length;f<p;f++){const y=d[f];n.bufferSubData(l,y.start*u.BYTES_PER_ELEMENT,u,y.start,y.count)}c.clearUpdateRanges()}c.onUploadCallback()}function s(a){return a.isInterleavedBufferAttribute&&(a=a.data),e.get(a)}function o(a){a.isInterleavedBufferAttribute&&(a=a.data);const c=e.get(a);c&&(n.deleteBuffer(c.buffer),e.delete(a))}function r(a,c){if(a.isInterleavedBufferAttribute&&(a=a.data),a.isGLBufferAttribute){const u=e.get(a);(!u||u.version<a.version)&&e.set(a,{buffer:a.buffer,type:a.type,bytesPerElement:a.elementSize,version:a.version});return}const l=e.get(a);if(l===void 0)e.set(a,t(a,c));else if(l.version<a.version){if(l.size!==a.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(l.buffer,a,c),l.version=a.version}}return{get:s,remove:o,update:r}}var rS=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,aS=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,cS=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,lS=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,uS=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,hS=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,dS=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,fS=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,pS=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,mS=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,gS=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,vS=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,yS=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,_S=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,bS=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,xS=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,SS=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,MS=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,TS=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,wS=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,ES=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,AS=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,CS=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,PS=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
mat3 transposeMat3( const in mat3 m ) {
	mat3 tmp;
	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );
	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );
	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );
	return tmp;
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,RS=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,LS=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,IS=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,DS=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,kS=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,NS=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,US="gl_FragColor = linearToOutputTexel( gl_FragColor );",BS=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,OS=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,zS=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
	
#endif`,FS=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,HS=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,GS=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,VS=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,WS=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,$S=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,ZS=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,XS=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,qS=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,jS=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,YS=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,JS=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,KS=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,QS=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,eM=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,tM=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,nM=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,iM=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,sM=`struct PhysicalMaterial {
	vec3 diffuseColor;
	float roughness;
	vec3 specularColor;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return saturate(v);
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColor;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;
	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;
	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );
	return saturate( DG * RECIPROCAL_PI );
}
vec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );
	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );
	vec4 r = roughness * c0 + c1;
	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;
	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;
	return fab;
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	vec2 fab = DFGApprox( normal, viewDir, roughness );
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
	#endif
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );
	#endif
	vec3 totalScattering = singleScattering + multiScattering;
	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );
	reflectedLight.indirectSpecular += radiance * singleScattering;
	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;
	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,oM=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,rM=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,aM=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,cM=`#if defined( USE_LOGDEPTHBUF )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,lM=`#if defined( USE_LOGDEPTHBUF )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,uM=`#ifdef USE_LOGDEPTHBUF
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,hM=`#ifdef USE_LOGDEPTHBUF
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,dM=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,fM=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,pM=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,mM=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,gM=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,vM=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,yM=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,_M=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,bM=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,xM=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,SM=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,MM=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,TM=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,wM=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,EM=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,AM=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,CM=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,PM=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,RM=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,LM=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,IM=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,DM=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,kM=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,NM=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,UM=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,BM=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,OM=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,zM=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,FM=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,HM=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {
		return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );
	}
	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {
		return unpackRGBATo2Half( texture2D( shadow, uv ) );
	}
	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){
		float occlusion = 1.0;
		vec2 distribution = texture2DDistribution( shadow, uv );
		float hard_shadow = step( compare , distribution.x );
		if (hard_shadow != 1.0 ) {
			float distance = compare - distribution.x ;
			float variance = max( 0.00000, distribution.y * distribution.y );
			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );
		}
		return occlusion;
	}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		if ( frustumTest ) {
		#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx0 = - texelSize.x * shadowRadius;
			float dy0 = - texelSize.y * shadowRadius;
			float dx1 = + texelSize.x * shadowRadius;
			float dy1 = + texelSize.y * shadowRadius;
			float dx2 = dx0 / 2.0;
			float dy2 = dy0 / 2.0;
			float dx3 = dx1 / 2.0;
			float dy3 = dy1 / 2.0;
			shadow = (
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )
			) * ( 1.0 / 17.0 );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			float dx = texelSize.x;
			float dy = texelSize.y;
			vec2 uv = shadowCoord.xy;
			vec2 f = fract( uv * shadowMapSize + 0.5 );
			uv -= f * texelSize;
			shadow = (
				texture2DCompare( shadowMap, uv, shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +
				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),
					 f.x ) +
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),
					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),
					 f.y ) +
				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),
						  f.x ),
					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),
						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),
						  f.x ),
					 f.y )
			) * ( 1.0 / 9.0 );
		#elif defined( SHADOWMAP_TYPE_VSM )
			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );
		#else
			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );
		#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	vec2 cubeToUV( vec3 v, float texelSizeY ) {
		vec3 absV = abs( v );
		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );
		absV *= scaleToCube;
		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );
		vec2 planar = v.xy;
		float almostATexel = 1.5 * texelSizeY;
		float almostOne = 1.0 - almostATexel;
		if ( absV.z >= almostOne ) {
			if ( v.z > 0.0 )
				planar.x = 4.0 - v.x;
		} else if ( absV.x >= almostOne ) {
			float signX = sign( v.x );
			planar.x = v.z * signX + 2.0 * signX;
		} else if ( absV.y >= almostOne ) {
			float signY = sign( v.y );
			planar.x = v.x + 2.0 * signY + 2.0;
			planar.y = v.z * signY - 2.0;
		}
		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );
	}
	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		
		float lightToPositionLength = length( lightToPosition );
		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {
			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );
			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )
				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;
				shadow = (
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +
					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )
				) * ( 1.0 / 9.0 );
			#else
				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
#endif`,GM=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,VM=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,WM=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,$M=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,ZM=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,XM=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,qM=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,jM=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,YM=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,JM=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,KM=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,QM=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,e1=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,t1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,n1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,i1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,s1=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;const o1=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,r1=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,a1=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,c1=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,l1=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,u1=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,h1=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,d1=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,f1=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,p1=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = packDepthToRGBA( dist );
}`,m1=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,g1=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,v1=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,y1=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,_1=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,b1=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,x1=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,S1=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,M1=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,T1=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,w1=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,E1=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <packing>
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,A1=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,C1=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,P1=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,R1=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );
		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;
	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,L1=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,I1=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <packing>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,D1=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,k1=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,N1=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,U1=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,B1=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,O1=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,et={alphahash_fragment:rS,alphahash_pars_fragment:aS,alphamap_fragment:cS,alphamap_pars_fragment:lS,alphatest_fragment:uS,alphatest_pars_fragment:hS,aomap_fragment:dS,aomap_pars_fragment:fS,batching_pars_vertex:pS,batching_vertex:mS,begin_vertex:gS,beginnormal_vertex:vS,bsdfs:yS,iridescence_fragment:_S,bumpmap_pars_fragment:bS,clipping_planes_fragment:xS,clipping_planes_pars_fragment:SS,clipping_planes_pars_vertex:MS,clipping_planes_vertex:TS,color_fragment:wS,color_pars_fragment:ES,color_pars_vertex:AS,color_vertex:CS,common:PS,cube_uv_reflection_fragment:RS,defaultnormal_vertex:LS,displacementmap_pars_vertex:IS,displacementmap_vertex:DS,emissivemap_fragment:kS,emissivemap_pars_fragment:NS,colorspace_fragment:US,colorspace_pars_fragment:BS,envmap_fragment:OS,envmap_common_pars_fragment:zS,envmap_pars_fragment:FS,envmap_pars_vertex:HS,envmap_physical_pars_fragment:KS,envmap_vertex:GS,fog_vertex:VS,fog_pars_vertex:WS,fog_fragment:$S,fog_pars_fragment:ZS,gradientmap_pars_fragment:XS,lightmap_pars_fragment:qS,lights_lambert_fragment:jS,lights_lambert_pars_fragment:YS,lights_pars_begin:JS,lights_toon_fragment:QS,lights_toon_pars_fragment:eM,lights_phong_fragment:tM,lights_phong_pars_fragment:nM,lights_physical_fragment:iM,lights_physical_pars_fragment:sM,lights_fragment_begin:oM,lights_fragment_maps:rM,lights_fragment_end:aM,logdepthbuf_fragment:cM,logdepthbuf_pars_fragment:lM,logdepthbuf_pars_vertex:uM,logdepthbuf_vertex:hM,map_fragment:dM,map_pars_fragment:fM,map_particle_fragment:pM,map_particle_pars_fragment:mM,metalnessmap_fragment:gM,metalnessmap_pars_fragment:vM,morphinstance_vertex:yM,morphcolor_vertex:_M,morphnormal_vertex:bM,morphtarget_pars_vertex:xM,morphtarget_vertex:SM,normal_fragment_begin:MM,normal_fragment_maps:TM,normal_pars_fragment:wM,normal_pars_vertex:EM,normal_vertex:AM,normalmap_pars_fragment:CM,clearcoat_normal_fragment_begin:PM,clearcoat_normal_fragment_maps:RM,clearcoat_pars_fragment:LM,iridescence_pars_fragment:IM,opaque_fragment:DM,packing:kM,premultiplied_alpha_fragment:NM,project_vertex:UM,dithering_fragment:BM,dithering_pars_fragment:OM,roughnessmap_fragment:zM,roughnessmap_pars_fragment:FM,shadowmap_pars_fragment:HM,shadowmap_pars_vertex:GM,shadowmap_vertex:VM,shadowmask_pars_fragment:WM,skinbase_vertex:$M,skinning_pars_vertex:ZM,skinning_vertex:XM,skinnormal_vertex:qM,specularmap_fragment:jM,specularmap_pars_fragment:YM,tonemapping_fragment:JM,tonemapping_pars_fragment:KM,transmission_fragment:QM,transmission_pars_fragment:e1,uv_pars_fragment:t1,uv_pars_vertex:n1,uv_vertex:i1,worldpos_vertex:s1,background_vert:o1,background_frag:r1,backgroundCube_vert:a1,backgroundCube_frag:c1,cube_vert:l1,cube_frag:u1,depth_vert:h1,depth_frag:d1,distanceRGBA_vert:f1,distanceRGBA_frag:p1,equirect_vert:m1,equirect_frag:g1,linedashed_vert:v1,linedashed_frag:y1,meshbasic_vert:_1,meshbasic_frag:b1,meshlambert_vert:x1,meshlambert_frag:S1,meshmatcap_vert:M1,meshmatcap_frag:T1,meshnormal_vert:w1,meshnormal_frag:E1,meshphong_vert:A1,meshphong_frag:C1,meshphysical_vert:P1,meshphysical_frag:R1,meshtoon_vert:L1,meshtoon_frag:I1,points_vert:D1,points_frag:k1,shadow_vert:N1,shadow_frag:U1,sprite_vert:B1,sprite_frag:O1},be={common:{diffuse:{value:new Ze(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Ke},alphaMap:{value:null},alphaMapTransform:{value:new Ke},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Ke}},envmap:{envMap:{value:null},envMapRotation:{value:new Ke},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Ke}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Ke}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Ke},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Ke},normalScale:{value:new he(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Ke},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Ke}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Ke}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Ke}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Ze(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new Ze(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Ke},alphaTest:{value:0},uvTransform:{value:new Ke}},sprite:{diffuse:{value:new Ze(16777215)},opacity:{value:1},center:{value:new he(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Ke},alphaMap:{value:null},alphaMapTransform:{value:new Ke},alphaTest:{value:0}}},Vn={basic:{uniforms:un([be.common,be.specularmap,be.envmap,be.aomap,be.lightmap,be.fog]),vertexShader:et.meshbasic_vert,fragmentShader:et.meshbasic_frag},lambert:{uniforms:un([be.common,be.specularmap,be.envmap,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.fog,be.lights,{emissive:{value:new Ze(0)}}]),vertexShader:et.meshlambert_vert,fragmentShader:et.meshlambert_frag},phong:{uniforms:un([be.common,be.specularmap,be.envmap,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.fog,be.lights,{emissive:{value:new Ze(0)},specular:{value:new Ze(1118481)},shininess:{value:30}}]),vertexShader:et.meshphong_vert,fragmentShader:et.meshphong_frag},standard:{uniforms:un([be.common,be.envmap,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.roughnessmap,be.metalnessmap,be.fog,be.lights,{emissive:{value:new Ze(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag},toon:{uniforms:un([be.common,be.aomap,be.lightmap,be.emissivemap,be.bumpmap,be.normalmap,be.displacementmap,be.gradientmap,be.fog,be.lights,{emissive:{value:new Ze(0)}}]),vertexShader:et.meshtoon_vert,fragmentShader:et.meshtoon_frag},matcap:{uniforms:un([be.common,be.bumpmap,be.normalmap,be.displacementmap,be.fog,{matcap:{value:null}}]),vertexShader:et.meshmatcap_vert,fragmentShader:et.meshmatcap_frag},points:{uniforms:un([be.points,be.fog]),vertexShader:et.points_vert,fragmentShader:et.points_frag},dashed:{uniforms:un([be.common,be.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:et.linedashed_vert,fragmentShader:et.linedashed_frag},depth:{uniforms:un([be.common,be.displacementmap]),vertexShader:et.depth_vert,fragmentShader:et.depth_frag},normal:{uniforms:un([be.common,be.bumpmap,be.normalmap,be.displacementmap,{opacity:{value:1}}]),vertexShader:et.meshnormal_vert,fragmentShader:et.meshnormal_frag},sprite:{uniforms:un([be.sprite,be.fog]),vertexShader:et.sprite_vert,fragmentShader:et.sprite_frag},background:{uniforms:{uvTransform:{value:new Ke},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:et.background_vert,fragmentShader:et.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Ke}},vertexShader:et.backgroundCube_vert,fragmentShader:et.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:et.cube_vert,fragmentShader:et.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:et.equirect_vert,fragmentShader:et.equirect_frag},distanceRGBA:{uniforms:un([be.common,be.displacementmap,{referencePosition:{value:new L},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:et.distanceRGBA_vert,fragmentShader:et.distanceRGBA_frag},shadow:{uniforms:un([be.lights,be.fog,{color:{value:new Ze(0)},opacity:{value:1}}]),vertexShader:et.shadow_vert,fragmentShader:et.shadow_frag}};Vn.physical={uniforms:un([Vn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Ke},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Ke},clearcoatNormalScale:{value:new he(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Ke},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Ke},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Ke},sheen:{value:0},sheenColor:{value:new Ze(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Ke},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Ke},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Ke},transmissionSamplerSize:{value:new he},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Ke},attenuationDistance:{value:0},attenuationColor:{value:new Ze(0)},specularColor:{value:new Ze(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Ke},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Ke},anisotropyVector:{value:new he},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Ke}}]),vertexShader:et.meshphysical_vert,fragmentShader:et.meshphysical_frag};const Fr={r:0,b:0,g:0},Vi=new Yn,z1=new Mt;function F1(n,e,t,i,s,o,r){const a=new Ze(0);let c=o===!0?0:1,l,u,d=null,h=0,f=null;function p(b){let v=b.isScene===!0?b.background:null;return v&&v.isTexture&&(v=(b.backgroundBlurriness>0?t:e).get(v)),v}function y(b){let v=!1;const w=p(b);w===null?m(a,c):w&&w.isColor&&(m(w,1),v=!0);const x=n.xr.getEnvironmentBlendMode();x==="additive"?i.buffers.color.setClear(0,0,0,1,r):x==="alpha-blend"&&i.buffers.color.setClear(0,0,0,0,r),(n.autoClear||v)&&(i.buffers.depth.setTest(!0),i.buffers.depth.setMask(!0),i.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function g(b,v){const w=p(v);w&&(w.isCubeTexture||w.mapping===Sa)?(u===void 0&&(u=new U(new it(1,1,1),new fi({name:"BackgroundCubeMaterial",uniforms:qs(Vn.backgroundCube.uniforms),vertexShader:Vn.backgroundCube.vertexShader,fragmentShader:Vn.backgroundCube.fragmentShader,side:on,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),u.geometry.deleteAttribute("normal"),u.geometry.deleteAttribute("uv"),u.onBeforeRender=function(x,E,A){this.matrixWorld.copyPosition(A.matrixWorld)},Object.defineProperty(u.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(u)),Vi.copy(v.backgroundRotation),Vi.x*=-1,Vi.y*=-1,Vi.z*=-1,w.isCubeTexture&&w.isRenderTargetTexture===!1&&(Vi.y*=-1,Vi.z*=-1),u.material.uniforms.envMap.value=w,u.material.uniforms.flipEnvMap.value=w.isCubeTexture&&w.isRenderTargetTexture===!1?-1:1,u.material.uniforms.backgroundBlurriness.value=v.backgroundBlurriness,u.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,u.material.uniforms.backgroundRotation.value.setFromMatrix4(z1.makeRotationFromEuler(Vi)),u.material.toneMapped=pt.getTransfer(w.colorSpace)!==xt,(d!==w||h!==w.version||f!==n.toneMapping)&&(u.material.needsUpdate=!0,d=w,h=w.version,f=n.toneMapping),u.layers.enableAll(),b.unshift(u,u.geometry,u.material,0,0,null)):w&&w.isTexture&&(l===void 0&&(l=new U(new hn(2,2),new fi({name:"BackgroundMaterial",uniforms:qs(Vn.background.uniforms),vertexShader:Vn.background.vertexShader,fragmentShader:Vn.background.fragmentShader,side:ki,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(l)),l.material.uniforms.t2D.value=w,l.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,l.material.toneMapped=pt.getTransfer(w.colorSpace)!==xt,w.matrixAutoUpdate===!0&&w.updateMatrix(),l.material.uniforms.uvTransform.value.copy(w.matrix),(d!==w||h!==w.version||f!==n.toneMapping)&&(l.material.needsUpdate=!0,d=w,h=w.version,f=n.toneMapping),l.layers.enableAll(),b.unshift(l,l.geometry,l.material,0,0,null))}function m(b,v){b.getRGB(Fr,sp(n)),i.buffers.color.setClear(Fr.r,Fr.g,Fr.b,v,r)}function _(){u!==void 0&&(u.geometry.dispose(),u.material.dispose(),u=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0)}return{getClearColor:function(){return a},setClearColor:function(b,v=1){a.set(b),c=v,m(a,c)},getClearAlpha:function(){return c},setClearAlpha:function(b){c=b,m(a,c)},render:y,addToRenderList:g,dispose:_}}function H1(n,e){const t=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},s=h(null);let o=s,r=!1;function a(M,R,N,k,V){let $=!1;const z=d(k,N,R);o!==z&&(o=z,l(o.object)),$=f(M,k,N,V),$&&p(M,k,N,V),V!==null&&e.update(V,n.ELEMENT_ARRAY_BUFFER),($||r)&&(r=!1,v(M,R,N,k),V!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get(V).buffer))}function c(){return n.createVertexArray()}function l(M){return n.bindVertexArray(M)}function u(M){return n.deleteVertexArray(M)}function d(M,R,N){const k=N.wireframe===!0;let V=i[M.id];V===void 0&&(V={},i[M.id]=V);let $=V[R.id];$===void 0&&($={},V[R.id]=$);let z=$[k];return z===void 0&&(z=h(c()),$[k]=z),z}function h(M){const R=[],N=[],k=[];for(let V=0;V<t;V++)R[V]=0,N[V]=0,k[V]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:R,enabledAttributes:N,attributeDivisors:k,object:M,attributes:{},index:null}}function f(M,R,N,k){const V=o.attributes,$=R.attributes;let z=0;const O=N.getAttributes();for(const W in O)if(O[W].location>=0){const ae=V[W];let ge=$[W];if(ge===void 0&&(W==="instanceMatrix"&&M.instanceMatrix&&(ge=M.instanceMatrix),W==="instanceColor"&&M.instanceColor&&(ge=M.instanceColor)),ae===void 0||ae.attribute!==ge||ge&&ae.data!==ge.data)return!0;z++}return o.attributesNum!==z||o.index!==k}function p(M,R,N,k){const V={},$=R.attributes;let z=0;const O=N.getAttributes();for(const W in O)if(O[W].location>=0){let ae=$[W];ae===void 0&&(W==="instanceMatrix"&&M.instanceMatrix&&(ae=M.instanceMatrix),W==="instanceColor"&&M.instanceColor&&(ae=M.instanceColor));const ge={};ge.attribute=ae,ae&&ae.data&&(ge.data=ae.data),V[W]=ge,z++}o.attributes=V,o.attributesNum=z,o.index=k}function y(){const M=o.newAttributes;for(let R=0,N=M.length;R<N;R++)M[R]=0}function g(M){m(M,0)}function m(M,R){const N=o.newAttributes,k=o.enabledAttributes,V=o.attributeDivisors;N[M]=1,k[M]===0&&(n.enableVertexAttribArray(M),k[M]=1),V[M]!==R&&(n.vertexAttribDivisor(M,R),V[M]=R)}function _(){const M=o.newAttributes,R=o.enabledAttributes;for(let N=0,k=R.length;N<k;N++)R[N]!==M[N]&&(n.disableVertexAttribArray(N),R[N]=0)}function b(M,R,N,k,V,$,z){z===!0?n.vertexAttribIPointer(M,R,N,V,$):n.vertexAttribPointer(M,R,N,k,V,$)}function v(M,R,N,k){y();const V=k.attributes,$=N.getAttributes(),z=R.defaultAttributeValues;for(const O in $){const W=$[O];if(W.location>=0){let le=V[O];if(le===void 0&&(O==="instanceMatrix"&&M.instanceMatrix&&(le=M.instanceMatrix),O==="instanceColor"&&M.instanceColor&&(le=M.instanceColor)),le!==void 0){const ae=le.normalized,ge=le.itemSize,Fe=e.get(le);if(Fe===void 0)continue;const je=Fe.buffer,ee=Fe.type,ue=Fe.bytesPerElement,Ee=ee===n.INT||ee===n.UNSIGNED_INT||le.gpuType===Hl;if(le.isInterleavedBufferAttribute){const ve=le.data,Ie=ve.stride,nt=le.offset;if(ve.isInstancedInterleavedBuffer){for(let He=0;He<W.locationSize;He++)m(W.location+He,ve.meshPerAttribute);M.isInstancedMesh!==!0&&k._maxInstanceCount===void 0&&(k._maxInstanceCount=ve.meshPerAttribute*ve.count)}else for(let He=0;He<W.locationSize;He++)g(W.location+He);n.bindBuffer(n.ARRAY_BUFFER,je);for(let He=0;He<W.locationSize;He++)b(W.location+He,ge/W.locationSize,ee,ae,Ie*ue,(nt+ge/W.locationSize*He)*ue,Ee)}else{if(le.isInstancedBufferAttribute){for(let ve=0;ve<W.locationSize;ve++)m(W.location+ve,le.meshPerAttribute);M.isInstancedMesh!==!0&&k._maxInstanceCount===void 0&&(k._maxInstanceCount=le.meshPerAttribute*le.count)}else for(let ve=0;ve<W.locationSize;ve++)g(W.location+ve);n.bindBuffer(n.ARRAY_BUFFER,je);for(let ve=0;ve<W.locationSize;ve++)b(W.location+ve,ge/W.locationSize,ee,ae,ge*ue,ge/W.locationSize*ve*ue,Ee)}}else if(z!==void 0){const ae=z[O];if(ae!==void 0)switch(ae.length){case 2:n.vertexAttrib2fv(W.location,ae);break;case 3:n.vertexAttrib3fv(W.location,ae);break;case 4:n.vertexAttrib4fv(W.location,ae);break;default:n.vertexAttrib1fv(W.location,ae)}}}}_()}function w(){A();for(const M in i){const R=i[M];for(const N in R){const k=R[N];for(const V in k)u(k[V].object),delete k[V];delete R[N]}delete i[M]}}function x(M){if(i[M.id]===void 0)return;const R=i[M.id];for(const N in R){const k=R[N];for(const V in k)u(k[V].object),delete k[V];delete R[N]}delete i[M.id]}function E(M){for(const R in i){const N=i[R];if(N[M.id]===void 0)continue;const k=N[M.id];for(const V in k)u(k[V].object),delete k[V];delete N[M.id]}}function A(){S(),r=!0,o!==s&&(o=s,l(o.object))}function S(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:a,reset:A,resetDefaultState:S,dispose:w,releaseStatesOfGeometry:x,releaseStatesOfProgram:E,initAttributes:y,enableAttribute:g,disableUnusedAttributes:_}}function G1(n,e,t){let i;function s(l){i=l}function o(l,u){n.drawArrays(i,l,u),t.update(u,i,1)}function r(l,u,d){d!==0&&(n.drawArraysInstanced(i,l,u,d),t.update(u,i,d))}function a(l,u,d){if(d===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,l,0,u,0,d);let f=0;for(let p=0;p<d;p++)f+=u[p];t.update(f,i,1)}function c(l,u,d,h){if(d===0)return;const f=e.get("WEBGL_multi_draw");if(f===null)for(let p=0;p<l.length;p++)r(l[p],u[p],h[p]);else{f.multiDrawArraysInstancedWEBGL(i,l,0,u,0,h,0,d);let p=0;for(let y=0;y<d;y++)p+=u[y]*h[y];t.update(p,i,1)}}this.setMode=s,this.render=o,this.renderInstances=r,this.renderMultiDraw=a,this.renderMultiDrawInstances=c}function V1(n,e,t,i){let s;function o(){if(s!==void 0)return s;if(e.has("EXT_texture_filter_anisotropic")===!0){const E=e.get("EXT_texture_filter_anisotropic");s=n.getParameter(E.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function r(E){return!(E!==Fn&&i.convert(E)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function a(E){const A=E===$o&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(E!==di&&i.convert(E)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE)&&E!==ai&&!A)}function c(E){if(E==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";E="mediump"}return E==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let l=t.precision!==void 0?t.precision:"highp";const u=c(l);u!==l&&(console.warn("THREE.WebGLRenderer:",l,"not supported, using",u,"instead."),l=u);const d=t.logarithmicDepthBuffer===!0,h=t.reverseDepthBuffer===!0&&e.has("EXT_clip_control"),f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),p=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),y=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),m=n.getParameter(n.MAX_VERTEX_ATTRIBS),_=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),b=n.getParameter(n.MAX_VARYING_VECTORS),v=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),w=p>0,x=n.getParameter(n.MAX_SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:o,getMaxPrecision:c,textureFormatReadable:r,textureTypeReadable:a,precision:l,logarithmicDepthBuffer:d,reverseDepthBuffer:h,maxTextures:f,maxVertexTextures:p,maxTextureSize:y,maxCubemapSize:g,maxAttributes:m,maxVertexUniforms:_,maxVaryings:b,maxFragmentUniforms:v,vertexTextures:w,maxSamples:x}}function W1(n){const e=this;let t=null,i=0,s=!1,o=!1;const r=new oi,a=new Ke,c={value:null,needsUpdate:!1};this.uniform=c,this.numPlanes=0,this.numIntersection=0,this.init=function(d,h){const f=d.length!==0||h||i!==0||s;return s=h,i=d.length,f},this.beginShadows=function(){o=!0,u(null)},this.endShadows=function(){o=!1},this.setGlobalState=function(d,h){t=u(d,h,0)},this.setState=function(d,h,f){const p=d.clippingPlanes,y=d.clipIntersection,g=d.clipShadows,m=n.get(d);if(!s||p===null||p.length===0||o&&!g)o?u(null):l();else{const _=o?0:i,b=_*4;let v=m.clippingState||null;c.value=v,v=u(p,h,b,f);for(let w=0;w!==b;++w)v[w]=t[w];m.clippingState=v,this.numIntersection=y?this.numPlanes:0,this.numPlanes+=_}};function l(){c.value!==t&&(c.value=t,c.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function u(d,h,f,p){const y=d!==null?d.length:0;let g=null;if(y!==0){if(g=c.value,p!==!0||g===null){const m=f+y*4,_=h.matrixWorldInverse;a.getNormalMatrix(_),(g===null||g.length<m)&&(g=new Float32Array(m));for(let b=0,v=f;b!==y;++b,v+=4)r.copy(d[b]).applyMatrix4(_,a),r.normal.toArray(g,v),g[v+3]=r.constant}c.value=g,c.needsUpdate=!0}return e.numPlanes=y,e.numIntersection=0,g}}function $1(n){let e=new WeakMap;function t(r,a){return a===Hc?r.mapping=$s:a===Gc&&(r.mapping=Zs),r}function i(r){if(r&&r.isTexture){const a=r.mapping;if(a===Hc||a===Gc)if(e.has(r)){const c=e.get(r).texture;return t(c,r.mapping)}else{const c=r.image;if(c&&c.height>0){const l=new lx(c.height);return l.fromEquirectangularTexture(n,r),e.set(r,l),r.addEventListener("dispose",s),t(l.texture,r.mapping)}else return null}}return r}function s(r){const a=r.target;a.removeEventListener("dispose",s);const c=e.get(a);c!==void 0&&(e.delete(a),c.dispose())}function o(){e=new WeakMap}return{get:i,dispose:o}}const ks=4,Fh=[.125,.215,.35,.446,.526,.582],ji=20,dc=new xp,Hh=new Ze;let fc=null,pc=0,mc=0,gc=!1;const $i=(1+Math.sqrt(5))/2,Ps=1/$i,Gh=[new L(-$i,Ps,0),new L($i,Ps,0),new L(-Ps,0,$i),new L(Ps,0,$i),new L(0,$i,-Ps),new L(0,$i,Ps),new L(-1,1,-1),new L(1,1,-1),new L(-1,1,1),new L(1,1,1)],Z1=new L;class xl{constructor(e){this._renderer=e,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._lodPlanes=[],this._sizeLods=[],this._sigmas=[],this._blurMaterial=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._compileMaterial(this._blurMaterial)}fromScene(e,t=0,i=.1,s=100,o={}){const{size:r=256,position:a=Z1}=o;fc=this._renderer.getRenderTarget(),pc=this._renderer.getActiveCubeFace(),mc=this._renderer.getActiveMipmapLevel(),gc=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(r);const c=this._allocateTargets();return c.depthBuffer=!0,this._sceneToCubeUV(e,i,s,c,a),t>0&&this._blur(c,0,0,t),this._applyPMREM(c),this._cleanup(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=$h(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Wh(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose()}_setSize(e){this._lodMax=Math.floor(Math.log2(e)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let e=0;e<this._lodPlanes.length;e++)this._lodPlanes[e].dispose()}_cleanup(e){this._renderer.setRenderTarget(fc,pc,mc),this._renderer.xr.enabled=gc,e.scissorTest=!1,Hr(e,0,0,e.width,e.height)}_fromTexture(e,t){e.mapping===$s||e.mapping===Zs?this._setSize(e.image.length===0?16:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4),fc=this._renderer.getRenderTarget(),pc=this._renderer.getActiveCubeFace(),mc=this._renderer.getActiveMipmapLevel(),gc=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;const i=t||this._allocateTargets();return this._textureToCubeUV(e,i),this._applyPMREM(i),this._cleanup(i),i}_allocateTargets(){const e=3*Math.max(this._cubeSize,112),t=4*this._cubeSize,i={magFilter:$n,minFilter:$n,generateMipmaps:!1,type:$o,format:Fn,colorSpace:Xs,depthBuffer:!1},s=Vh(e,t,i);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==e||this._pingPongRenderTarget.height!==t){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Vh(e,t,i);const{_lodMax:o}=this;({sizeLods:this._sizeLods,lodPlanes:this._lodPlanes,sigmas:this._sigmas}=X1(o)),this._blurMaterial=q1(o,e,t)}return s}_compileMaterial(e){const t=new U(this._lodPlanes[0],e);this._renderer.compile(t,dc)}_sceneToCubeUV(e,t,i,s,o){const c=new Pn(90,1,t,i),l=[1,-1,1,1,1,1],u=[1,1,1,-1,-1,-1],d=this._renderer,h=d.autoClear,f=d.toneMapping;d.getClearColor(Hh),d.toneMapping=Ri,d.autoClear=!1;const p=new ht({name:"PMREM.Background",side:on,depthWrite:!1,depthTest:!1}),y=new U(new it,p);let g=!1;const m=e.background;m?m.isColor&&(p.color.copy(m),e.background=null,g=!0):(p.color.copy(Hh),g=!0);for(let _=0;_<6;_++){const b=_%3;b===0?(c.up.set(0,l[_],0),c.position.set(o.x,o.y,o.z),c.lookAt(o.x+u[_],o.y,o.z)):b===1?(c.up.set(0,0,l[_]),c.position.set(o.x,o.y,o.z),c.lookAt(o.x,o.y+u[_],o.z)):(c.up.set(0,l[_],0),c.position.set(o.x,o.y,o.z),c.lookAt(o.x,o.y,o.z+u[_]));const v=this._cubeSize;Hr(s,b*v,_>2?v:0,v,v),d.setRenderTarget(s),g&&d.render(y,c),d.render(e,c)}y.geometry.dispose(),y.material.dispose(),d.toneMapping=f,d.autoClear=h,e.background=m}_textureToCubeUV(e,t){const i=this._renderer,s=e.mapping===$s||e.mapping===Zs;s?(this._cubemapMaterial===null&&(this._cubemapMaterial=$h()),this._cubemapMaterial.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Wh());const o=s?this._cubemapMaterial:this._equirectMaterial,r=new U(this._lodPlanes[0],o),a=o.uniforms;a.envMap.value=e;const c=this._cubeSize;Hr(t,0,0,3*c,2*c),i.setRenderTarget(t),i.render(r,dc)}_applyPMREM(e){const t=this._renderer,i=t.autoClear;t.autoClear=!1;const s=this._lodPlanes.length;for(let o=1;o<s;o++){const r=Math.sqrt(this._sigmas[o]*this._sigmas[o]-this._sigmas[o-1]*this._sigmas[o-1]),a=Gh[(s-o-1)%Gh.length];this._blur(e,o-1,o,r,a)}t.autoClear=i}_blur(e,t,i,s,o){const r=this._pingPongRenderTarget;this._halfBlur(e,r,t,i,s,"latitudinal",o),this._halfBlur(r,e,i,i,s,"longitudinal",o)}_halfBlur(e,t,i,s,o,r,a){const c=this._renderer,l=this._blurMaterial;r!=="latitudinal"&&r!=="longitudinal"&&console.error("blur direction must be either latitudinal or longitudinal!");const u=3,d=new U(this._lodPlanes[s],l),h=l.uniforms,f=this._sizeLods[i]-1,p=isFinite(o)?Math.PI/(2*f):2*Math.PI/(2*ji-1),y=o/p,g=isFinite(o)?1+Math.floor(u*y):ji;g>ji&&console.warn(`sigmaRadians, ${o}, is too large and will clip, as it requested ${g} samples when the maximum is set to ${ji}`);const m=[];let _=0;for(let E=0;E<ji;++E){const A=E/y,S=Math.exp(-A*A/2);m.push(S),E===0?_+=S:E<g&&(_+=2*S)}for(let E=0;E<m.length;E++)m[E]=m[E]/_;h.envMap.value=e.texture,h.samples.value=g,h.weights.value=m,h.latitudinal.value=r==="latitudinal",a&&(h.poleAxis.value=a);const{_lodMax:b}=this;h.dTheta.value=p,h.mipInt.value=b-i;const v=this._sizeLods[s],w=3*v*(s>b-ks?s-b+ks:0),x=4*(this._cubeSize-v);Hr(t,w,x,3*v,2*v),c.setRenderTarget(t),c.render(d,dc)}}function X1(n){const e=[],t=[],i=[];let s=n;const o=n-ks+1+Fh.length;for(let r=0;r<o;r++){const a=Math.pow(2,s);t.push(a);let c=1/a;r>n-ks?c=Fh[r-n+ks-1]:r===0&&(c=0),i.push(c);const l=1/(a-2),u=-l,d=1+l,h=[u,u,d,u,d,d,u,u,d,d,u,d],f=6,p=6,y=3,g=2,m=1,_=new Float32Array(y*p*f),b=new Float32Array(g*p*f),v=new Float32Array(m*p*f);for(let x=0;x<f;x++){const E=x%3*2/3-1,A=x>2?0:-1,S=[E,A,0,E+2/3,A,0,E+2/3,A+1,0,E,A,0,E+2/3,A+1,0,E,A+1,0];_.set(S,y*p*x),b.set(h,g*p*x);const M=[x,x,x,x,x,x];v.set(M,m*p*x)}const w=new At;w.setAttribute("position",new vn(_,y)),w.setAttribute("uv",new vn(b,g)),w.setAttribute("faceIndex",new vn(v,m)),e.push(w),s>ks&&s--}return{lodPlanes:e,sizeLods:t,sigmas:i}}function Vh(n,e,t){const i=new ns(n,e,t);return i.texture.mapping=Sa,i.texture.name="PMREM.cubeUv",i.scissorTest=!0,i}function Hr(n,e,t,i,s){n.viewport.set(e,t,i,s),n.scissor.set(e,t,i,s)}function q1(n,e,t){const i=new Float32Array(ji),s=new L(0,1,0);return new fi({name:"SphericalGaussianBlur",defines:{n:ji,CUBEUV_TEXEL_WIDTH:1/e,CUBEUV_TEXEL_HEIGHT:1/t,CUBEUV_MAX_MIP:`${n}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:i},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:s}},vertexShader:su(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:Pi,depthTest:!1,depthWrite:!1})}function Wh(){return new fi({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:su(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:Pi,depthTest:!1,depthWrite:!1})}function $h(){return new fi({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:su(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Pi,depthTest:!1,depthWrite:!1})}function su(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function j1(n){let e=new WeakMap,t=null;function i(a){if(a&&a.isTexture){const c=a.mapping,l=c===Hc||c===Gc,u=c===$s||c===Zs;if(l||u){let d=e.get(a);const h=d!==void 0?d.texture.pmremVersion:0;if(a.isRenderTargetTexture&&a.pmremVersion!==h)return t===null&&(t=new xl(n)),d=l?t.fromEquirectangular(a,d):t.fromCubemap(a,d),d.texture.pmremVersion=a.pmremVersion,e.set(a,d),d.texture;if(d!==void 0)return d.texture;{const f=a.image;return l&&f&&f.height>0||u&&f&&s(f)?(t===null&&(t=new xl(n)),d=l?t.fromEquirectangular(a):t.fromCubemap(a),d.texture.pmremVersion=a.pmremVersion,e.set(a,d),a.addEventListener("dispose",o),d.texture):null}}}return a}function s(a){let c=0;const l=6;for(let u=0;u<l;u++)a[u]!==void 0&&c++;return c===l}function o(a){const c=a.target;c.removeEventListener("dispose",o);const l=e.get(c);l!==void 0&&(e.delete(c),l.dispose())}function r(){e=new WeakMap,t!==null&&(t.dispose(),t=null)}return{get:i,dispose:r}}function Y1(n){const e={};function t(i){if(e[i]!==void 0)return e[i];let s;switch(i){case"WEBGL_depth_texture":s=n.getExtension("WEBGL_depth_texture")||n.getExtension("MOZ_WEBGL_depth_texture")||n.getExtension("WEBKIT_WEBGL_depth_texture");break;case"EXT_texture_filter_anisotropic":s=n.getExtension("EXT_texture_filter_anisotropic")||n.getExtension("MOZ_EXT_texture_filter_anisotropic")||n.getExtension("WEBKIT_EXT_texture_filter_anisotropic");break;case"WEBGL_compressed_texture_s3tc":s=n.getExtension("WEBGL_compressed_texture_s3tc")||n.getExtension("MOZ_WEBGL_compressed_texture_s3tc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_s3tc");break;case"WEBGL_compressed_texture_pvrtc":s=n.getExtension("WEBGL_compressed_texture_pvrtc")||n.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");break;default:s=n.getExtension(i)}return e[i]=s,s}return{has:function(i){return t(i)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(i){const s=t(i);return s===null&&Qr("THREE.WebGLRenderer: "+i+" extension not supported."),s}}}function J1(n,e,t,i){const s={},o=new WeakMap;function r(d){const h=d.target;h.index!==null&&e.remove(h.index);for(const p in h.attributes)e.remove(h.attributes[p]);h.removeEventListener("dispose",r),delete s[h.id];const f=o.get(h);f&&(e.remove(f),o.delete(h)),i.releaseStatesOfGeometry(h),h.isInstancedBufferGeometry===!0&&delete h._maxInstanceCount,t.memory.geometries--}function a(d,h){return s[h.id]===!0||(h.addEventListener("dispose",r),s[h.id]=!0,t.memory.geometries++),h}function c(d){const h=d.attributes;for(const f in h)e.update(h[f],n.ARRAY_BUFFER)}function l(d){const h=[],f=d.index,p=d.attributes.position;let y=0;if(f!==null){const _=f.array;y=f.version;for(let b=0,v=_.length;b<v;b+=3){const w=_[b+0],x=_[b+1],E=_[b+2];h.push(w,x,x,E,E,w)}}else if(p!==void 0){const _=p.array;y=p.version;for(let b=0,v=_.length/3-1;b<v;b+=3){const w=b+0,x=b+1,E=b+2;h.push(w,x,x,E,E,w)}}else return;const g=new(Qf(h)?ip:np)(h,1);g.version=y;const m=o.get(d);m&&e.remove(m),o.set(d,g)}function u(d){const h=o.get(d);if(h){const f=d.index;f!==null&&h.version<f.version&&l(d)}else l(d);return o.get(d)}return{get:a,update:c,getWireframeAttribute:u}}function K1(n,e,t){let i;function s(h){i=h}let o,r;function a(h){o=h.type,r=h.bytesPerElement}function c(h,f){n.drawElements(i,f,o,h*r),t.update(f,i,1)}function l(h,f,p){p!==0&&(n.drawElementsInstanced(i,f,o,h*r,p),t.update(f,i,p))}function u(h,f,p){if(p===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,f,0,o,h,0,p);let g=0;for(let m=0;m<p;m++)g+=f[m];t.update(g,i,1)}function d(h,f,p,y){if(p===0)return;const g=e.get("WEBGL_multi_draw");if(g===null)for(let m=0;m<h.length;m++)l(h[m]/r,f[m],y[m]);else{g.multiDrawElementsInstancedWEBGL(i,f,0,o,h,0,y,0,p);let m=0;for(let _=0;_<p;_++)m+=f[_]*y[_];t.update(m,i,1)}}this.setMode=s,this.setIndex=a,this.render=c,this.renderInstances=l,this.renderMultiDraw=u,this.renderMultiDrawInstances=d}function Q1(n){const e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(o,r,a){switch(t.calls++,r){case n.TRIANGLES:t.triangles+=a*(o/3);break;case n.LINES:t.lines+=a*(o/2);break;case n.LINE_STRIP:t.lines+=a*(o-1);break;case n.LINE_LOOP:t.lines+=a*o;break;case n.POINTS:t.points+=a*o;break;default:console.error("THREE.WebGLInfo: Unknown draw mode:",r);break}}function s(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:s,update:i}}function eT(n,e,t){const i=new WeakMap,s=new Ot;function o(r,a,c){const l=r.morphTargetInfluences,u=a.morphAttributes.position||a.morphAttributes.normal||a.morphAttributes.color,d=u!==void 0?u.length:0;let h=i.get(a);if(h===void 0||h.count!==d){let M=function(){A.dispose(),i.delete(a),a.removeEventListener("dispose",M)};var f=M;h!==void 0&&h.texture.dispose();const p=a.morphAttributes.position!==void 0,y=a.morphAttributes.normal!==void 0,g=a.morphAttributes.color!==void 0,m=a.morphAttributes.position||[],_=a.morphAttributes.normal||[],b=a.morphAttributes.color||[];let v=0;p===!0&&(v=1),y===!0&&(v=2),g===!0&&(v=3);let w=a.attributes.position.count*v,x=1;w>e.maxTextureSize&&(x=Math.ceil(w/e.maxTextureSize),w=e.maxTextureSize);const E=new Float32Array(w*x*4*d),A=new ep(E,w,x,d);A.type=ai,A.needsUpdate=!0;const S=v*4;for(let R=0;R<d;R++){const N=m[R],k=_[R],V=b[R],$=w*x*4*R;for(let z=0;z<N.count;z++){const O=z*S;p===!0&&(s.fromBufferAttribute(N,z),E[$+O+0]=s.x,E[$+O+1]=s.y,E[$+O+2]=s.z,E[$+O+3]=0),y===!0&&(s.fromBufferAttribute(k,z),E[$+O+4]=s.x,E[$+O+5]=s.y,E[$+O+6]=s.z,E[$+O+7]=0),g===!0&&(s.fromBufferAttribute(V,z),E[$+O+8]=s.x,E[$+O+9]=s.y,E[$+O+10]=s.z,E[$+O+11]=V.itemSize===4?s.w:1)}}h={count:d,texture:A,size:new he(w,x)},i.set(a,h),a.addEventListener("dispose",M)}if(r.isInstancedMesh===!0&&r.morphTexture!==null)c.getUniforms().setValue(n,"morphTexture",r.morphTexture,t);else{let p=0;for(let g=0;g<l.length;g++)p+=l[g];const y=a.morphTargetsRelative?1:1-p;c.getUniforms().setValue(n,"morphTargetBaseInfluence",y),c.getUniforms().setValue(n,"morphTargetInfluences",l)}c.getUniforms().setValue(n,"morphTargetsTexture",h.texture,t),c.getUniforms().setValue(n,"morphTargetsTextureSize",h.size)}return{update:o}}function tT(n,e,t,i){let s=new WeakMap;function o(c){const l=i.render.frame,u=c.geometry,d=e.get(c,u);if(s.get(d)!==l&&(e.update(d),s.set(d,l)),c.isInstancedMesh&&(c.hasEventListener("dispose",a)===!1&&c.addEventListener("dispose",a),s.get(c)!==l&&(t.update(c.instanceMatrix,n.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,n.ARRAY_BUFFER),s.set(c,l))),c.isSkinnedMesh){const h=c.skeleton;s.get(h)!==l&&(h.update(),s.set(h,l))}return d}function r(){s=new WeakMap}function a(c){const l=c.target;l.removeEventListener("dispose",a),t.remove(l.instanceMatrix),l.instanceColor!==null&&t.remove(l.instanceColor)}return{update:o,dispose:r}}const Mp=new dn,Zh=new up(1,1),Tp=new ep,wp=new Zb,Ep=new rp,Xh=[],qh=[],jh=new Float32Array(16),Yh=new Float32Array(9),Jh=new Float32Array(4);function Qs(n,e,t){const i=n[0];if(i<=0||i>0)return n;const s=e*t;let o=Xh[s];if(o===void 0&&(o=new Float32Array(s),Xh[s]=o),e!==0){i.toArray(o,0);for(let r=1,a=0;r!==e;++r)a+=t,n[r].toArray(o,a)}return o}function $t(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function Zt(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function Ea(n,e){let t=qh[e];t===void 0&&(t=new Int32Array(e),qh[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function nT(n,e){const t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function iT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if($t(t,e))return;n.uniform2fv(this.addr,e),Zt(t,e)}}function sT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if($t(t,e))return;n.uniform3fv(this.addr,e),Zt(t,e)}}function oT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if($t(t,e))return;n.uniform4fv(this.addr,e),Zt(t,e)}}function rT(n,e){const t=this.cache,i=e.elements;if(i===void 0){if($t(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),Zt(t,e)}else{if($t(t,i))return;Jh.set(i),n.uniformMatrix2fv(this.addr,!1,Jh),Zt(t,i)}}function aT(n,e){const t=this.cache,i=e.elements;if(i===void 0){if($t(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),Zt(t,e)}else{if($t(t,i))return;Yh.set(i),n.uniformMatrix3fv(this.addr,!1,Yh),Zt(t,i)}}function cT(n,e){const t=this.cache,i=e.elements;if(i===void 0){if($t(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),Zt(t,e)}else{if($t(t,i))return;jh.set(i),n.uniformMatrix4fv(this.addr,!1,jh),Zt(t,i)}}function lT(n,e){const t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function uT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if($t(t,e))return;n.uniform2iv(this.addr,e),Zt(t,e)}}function hT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if($t(t,e))return;n.uniform3iv(this.addr,e),Zt(t,e)}}function dT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if($t(t,e))return;n.uniform4iv(this.addr,e),Zt(t,e)}}function fT(n,e){const t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function pT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if($t(t,e))return;n.uniform2uiv(this.addr,e),Zt(t,e)}}function mT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if($t(t,e))return;n.uniform3uiv(this.addr,e),Zt(t,e)}}function gT(n,e){const t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if($t(t,e))return;n.uniform4uiv(this.addr,e),Zt(t,e)}}function vT(n,e,t){const i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s);let o;this.type===n.SAMPLER_2D_SHADOW?(Zh.compareFunction=Kf,o=Zh):o=Mp,t.setTexture2D(e||o,s)}function yT(n,e,t){const i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture3D(e||wp,s)}function _T(n,e,t){const i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTextureCube(e||Ep,s)}function bT(n,e,t){const i=this.cache,s=t.allocateTextureUnit();i[0]!==s&&(n.uniform1i(this.addr,s),i[0]=s),t.setTexture2DArray(e||Tp,s)}function xT(n){switch(n){case 5126:return nT;case 35664:return iT;case 35665:return sT;case 35666:return oT;case 35674:return rT;case 35675:return aT;case 35676:return cT;case 5124:case 35670:return lT;case 35667:case 35671:return uT;case 35668:case 35672:return hT;case 35669:case 35673:return dT;case 5125:return fT;case 36294:return pT;case 36295:return mT;case 36296:return gT;case 35678:case 36198:case 36298:case 36306:case 35682:return vT;case 35679:case 36299:case 36307:return yT;case 35680:case 36300:case 36308:case 36293:return _T;case 36289:case 36303:case 36311:case 36292:return bT}}function ST(n,e){n.uniform1fv(this.addr,e)}function MT(n,e){const t=Qs(e,this.size,2);n.uniform2fv(this.addr,t)}function TT(n,e){const t=Qs(e,this.size,3);n.uniform3fv(this.addr,t)}function wT(n,e){const t=Qs(e,this.size,4);n.uniform4fv(this.addr,t)}function ET(n,e){const t=Qs(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function AT(n,e){const t=Qs(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function CT(n,e){const t=Qs(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function PT(n,e){n.uniform1iv(this.addr,e)}function RT(n,e){n.uniform2iv(this.addr,e)}function LT(n,e){n.uniform3iv(this.addr,e)}function IT(n,e){n.uniform4iv(this.addr,e)}function DT(n,e){n.uniform1uiv(this.addr,e)}function kT(n,e){n.uniform2uiv(this.addr,e)}function NT(n,e){n.uniform3uiv(this.addr,e)}function UT(n,e){n.uniform4uiv(this.addr,e)}function BT(n,e,t){const i=this.cache,s=e.length,o=Ea(t,s);$t(i,o)||(n.uniform1iv(this.addr,o),Zt(i,o));for(let r=0;r!==s;++r)t.setTexture2D(e[r]||Mp,o[r])}function OT(n,e,t){const i=this.cache,s=e.length,o=Ea(t,s);$t(i,o)||(n.uniform1iv(this.addr,o),Zt(i,o));for(let r=0;r!==s;++r)t.setTexture3D(e[r]||wp,o[r])}function zT(n,e,t){const i=this.cache,s=e.length,o=Ea(t,s);$t(i,o)||(n.uniform1iv(this.addr,o),Zt(i,o));for(let r=0;r!==s;++r)t.setTextureCube(e[r]||Ep,o[r])}function FT(n,e,t){const i=this.cache,s=e.length,o=Ea(t,s);$t(i,o)||(n.uniform1iv(this.addr,o),Zt(i,o));for(let r=0;r!==s;++r)t.setTexture2DArray(e[r]||Tp,o[r])}function HT(n){switch(n){case 5126:return ST;case 35664:return MT;case 35665:return TT;case 35666:return wT;case 35674:return ET;case 35675:return AT;case 35676:return CT;case 5124:case 35670:return PT;case 35667:case 35671:return RT;case 35668:case 35672:return LT;case 35669:case 35673:return IT;case 5125:return DT;case 36294:return kT;case 36295:return NT;case 36296:return UT;case 35678:case 36198:case 36298:case 36306:case 35682:return BT;case 35679:case 36299:case 36307:return OT;case 35680:case 36300:case 36308:case 36293:return zT;case 36289:case 36303:case 36311:case 36292:return FT}}class GT{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=xT(t.type)}}class VT{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=HT(t.type)}}class WT{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){const s=this.seq;for(let o=0,r=s.length;o!==r;++o){const a=s[o];a.setValue(e,t[a.id],i)}}}const vc=/(\w+)(\])?(\[|\.)?/g;function Kh(n,e){n.seq.push(e),n.map[e.id]=e}function $T(n,e,t){const i=n.name,s=i.length;for(vc.lastIndex=0;;){const o=vc.exec(i),r=vc.lastIndex;let a=o[1];const c=o[2]==="]",l=o[3];if(c&&(a=a|0),l===void 0||l==="["&&r+2===s){Kh(t,l===void 0?new GT(a,n,e):new VT(a,n,e));break}else{let d=t.map[a];d===void 0&&(d=new WT(a),Kh(t,d)),t=d}}}class ea{constructor(e,t){this.seq=[],this.map={};const i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let s=0;s<i;++s){const o=e.getActiveUniform(t,s),r=e.getUniformLocation(t,o.name);$T(o,r,this)}}setValue(e,t,i,s){const o=this.map[t];o!==void 0&&o.setValue(e,i,s)}setOptional(e,t,i){const s=t[i];s!==void 0&&this.setValue(e,i,s)}static upload(e,t,i,s){for(let o=0,r=t.length;o!==r;++o){const a=t[o],c=i[a.id];c.needsUpdate!==!1&&a.setValue(e,c.value,s)}}static seqWithValue(e,t){const i=[];for(let s=0,o=e.length;s!==o;++s){const r=e[s];r.id in t&&i.push(r)}return i}}function Qh(n,e,t){const i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}const ZT=37297;let XT=0;function qT(n,e){const t=n.split(`
`),i=[],s=Math.max(e-6,0),o=Math.min(e+6,t.length);for(let r=s;r<o;r++){const a=r+1;i.push(`${a===e?">":" "} ${a}: ${t[r]}`)}return i.join(`
`)}const ed=new Ke;function jT(n){pt._getMatrix(ed,pt.workingColorSpace,n);const e=`mat3( ${ed.elements.map(t=>t.toFixed(4))} )`;switch(pt.getTransfer(n)){case ha:return[e,"LinearTransferOETF"];case xt:return[e,"sRGBTransferOETF"];default:return console.warn("THREE.WebGLProgram: Unsupported color space: ",n),[e,"LinearTransferOETF"]}}function td(n,e,t){const i=n.getShaderParameter(e,n.COMPILE_STATUS),s=n.getShaderInfoLog(e).trim();if(i&&s==="")return"";const o=/ERROR: 0:(\d+)/.exec(s);if(o){const r=parseInt(o[1]);return t.toUpperCase()+`

`+s+`

`+qT(n.getShaderSource(e),r)}else return s}function YT(n,e){const t=jT(e);return[`vec4 ${n}( vec4 value ) {`,`	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`,"}"].join(`
`)}function JT(n,e){let t;switch(e){case ib:t="Linear";break;case sb:t="Reinhard";break;case ob:t="Cineon";break;case zf:t="ACESFilmic";break;case ab:t="AgX";break;case cb:t="Neutral";break;case rb:t="Custom";break;default:console.warn("THREE.WebGLProgram: Unsupported toneMapping:",e),t="Linear"}return"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}const Gr=new L;function KT(){pt.getLuminanceCoefficients(Gr);const n=Gr.x.toFixed(4),e=Gr.y.toFixed(4),t=Gr.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${n}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function QT(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(To).join(`
`)}function ew(n){const e=[];for(const t in n){const i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function tw(n,e){const t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let s=0;s<i;s++){const o=n.getActiveAttrib(e,s),r=o.name;let a=1;o.type===n.FLOAT_MAT2&&(a=2),o.type===n.FLOAT_MAT3&&(a=3),o.type===n.FLOAT_MAT4&&(a=4),t[r]={type:o.type,location:n.getAttribLocation(e,r),locationSize:a}}return t}function To(n){return n!==""}function nd(n,e){const t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows)}function id(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}const nw=/^[ \t]*#include +<([\w\d./]+)>/gm;function Sl(n){return n.replace(nw,sw)}const iw=new Map;function sw(n,e){let t=et[e];if(t===void 0){const i=iw.get(e);if(i!==void 0)t=et[i],console.warn('THREE.WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',e,i);else throw new Error("Can not resolve #include <"+e+">")}return Sl(t)}const ow=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function sd(n){return n.replace(ow,rw)}function rw(n,e,t,i){let s="";for(let o=parseInt(e);o<parseInt(t);o++)s+=i.replace(/\[\s*i\s*\]/g,"[ "+o+" ]").replace(/UNROLLED_LOOP_INDEX/g,o);return s}function od(n){let e=`precision ${n.precision} float;
	precision ${n.precision} int;
	precision ${n.precision} sampler2D;
	precision ${n.precision} samplerCube;
	precision ${n.precision} sampler3D;
	precision ${n.precision} sampler2DArray;
	precision ${n.precision} sampler2DShadow;
	precision ${n.precision} samplerCubeShadow;
	precision ${n.precision} sampler2DArrayShadow;
	precision ${n.precision} isampler2D;
	precision ${n.precision} isampler3D;
	precision ${n.precision} isamplerCube;
	precision ${n.precision} isampler2DArray;
	precision ${n.precision} usampler2D;
	precision ${n.precision} usampler3D;
	precision ${n.precision} usamplerCube;
	precision ${n.precision} usampler2DArray;
	`;return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}function aw(n){let e="SHADOWMAP_TYPE_BASIC";return n.shadowMapType===Fl?e="SHADOWMAP_TYPE_PCF":n.shadowMapType===Bf?e="SHADOWMAP_TYPE_PCF_SOFT":n.shadowMapType===si&&(e="SHADOWMAP_TYPE_VSM"),e}function cw(n){let e="ENVMAP_TYPE_CUBE";if(n.envMap)switch(n.envMapMode){case $s:case Zs:e="ENVMAP_TYPE_CUBE";break;case Sa:e="ENVMAP_TYPE_CUBE_UV";break}return e}function lw(n){let e="ENVMAP_MODE_REFLECTION";if(n.envMap)switch(n.envMapMode){case Zs:e="ENVMAP_MODE_REFRACTION";break}return e}function uw(n){let e="ENVMAP_BLENDING_NONE";if(n.envMap)switch(n.combine){case Of:e="ENVMAP_BLENDING_MULTIPLY";break;case tb:e="ENVMAP_BLENDING_MIX";break;case nb:e="ENVMAP_BLENDING_ADD";break}return e}function hw(n){const e=n.envMapCubeUVHeight;if(e===null)return null;const t=Math.log2(e)-2,i=1/e;return{texelWidth:1/(3*Math.max(Math.pow(2,t),112)),texelHeight:i,maxMip:t}}function dw(n,e,t,i){const s=n.getContext(),o=t.defines;let r=t.vertexShader,a=t.fragmentShader;const c=aw(t),l=cw(t),u=lw(t),d=uw(t),h=hw(t),f=QT(t),p=ew(o),y=s.createProgram();let g,m,_=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(g=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p].filter(To).join(`
`),g.length>0&&(g+=`
`),m=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p].filter(To).join(`
`),m.length>0&&(m+=`
`)):(g=[od(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.reverseDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(To).join(`
`),m=[od(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,p,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+l:"",t.envMap?"#define "+u:"",t.envMap?"#define "+d:"",h?"#define CUBEUV_TEXEL_WIDTH "+h.texelWidth:"",h?"#define CUBEUV_TEXEL_HEIGHT "+h.texelHeight:"",h?"#define CUBEUV_MAX_MIP "+h.maxMip+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor||t.batchingColor?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+c:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGDEPTHBUF":"",t.reverseDepthBuffer?"#define USE_REVERSEDEPTHBUF":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Ri?"#define TONE_MAPPING":"",t.toneMapping!==Ri?et.tonemapping_pars_fragment:"",t.toneMapping!==Ri?JT("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",et.colorspace_pars_fragment,YT("linearToOutputTexel",t.outputColorSpace),KT(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(To).join(`
`)),r=Sl(r),r=nd(r,t),r=id(r,t),a=Sl(a),a=nd(a,t),a=id(a,t),r=sd(r),a=sd(a),t.isRawShaderMaterial!==!0&&(_=`#version 300 es
`,g=[f,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+g,m=["#define varying in",t.glslVersion===ih?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===ih?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+m);const b=_+g+r,v=_+m+a,w=Qh(s,s.VERTEX_SHADER,b),x=Qh(s,s.FRAGMENT_SHADER,v);s.attachShader(y,w),s.attachShader(y,x),t.index0AttributeName!==void 0?s.bindAttribLocation(y,0,t.index0AttributeName):t.morphTargets===!0&&s.bindAttribLocation(y,0,"position"),s.linkProgram(y);function E(R){if(n.debug.checkShaderErrors){const N=s.getProgramInfoLog(y).trim(),k=s.getShaderInfoLog(w).trim(),V=s.getShaderInfoLog(x).trim();let $=!0,z=!0;if(s.getProgramParameter(y,s.LINK_STATUS)===!1)if($=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(s,y,w,x);else{const O=td(s,w,"vertex"),W=td(s,x,"fragment");console.error("THREE.WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(y,s.VALIDATE_STATUS)+`

Material Name: `+R.name+`
Material Type: `+R.type+`

Program Info Log: `+N+`
`+O+`
`+W)}else N!==""?console.warn("THREE.WebGLProgram: Program Info Log:",N):(k===""||V==="")&&(z=!1);z&&(R.diagnostics={runnable:$,programLog:N,vertexShader:{log:k,prefix:g},fragmentShader:{log:V,prefix:m}})}s.deleteShader(w),s.deleteShader(x),A=new ea(s,y),S=tw(s,y)}let A;this.getUniforms=function(){return A===void 0&&E(this),A};let S;this.getAttributes=function(){return S===void 0&&E(this),S};let M=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return M===!1&&(M=s.getProgramParameter(y,ZT)),M},this.destroy=function(){i.releaseStatesOfProgram(this),s.deleteProgram(y),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=XT++,this.cacheKey=e,this.usedTimes=1,this.program=y,this.vertexShader=w,this.fragmentShader=x,this}let fw=0;class pw{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e){const t=e.vertexShader,i=e.fragmentShader,s=this._getShaderStage(t),o=this._getShaderStage(i),r=this._getShaderCacheForMaterial(e);return r.has(s)===!1&&(r.add(s),s.usedTimes++),r.has(o)===!1&&(r.add(o),o.usedTimes++),this}remove(e){const t=this.materialCache.get(e);for(const i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderID(e){return this._getShaderStage(e.vertexShader).id}getFragmentShaderID(e){return this._getShaderStage(e.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){const t=this.materialCache;let i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){const t=this.shaderCache;let i=t.get(e);return i===void 0&&(i=new mw(e),t.set(e,i)),i}}class mw{constructor(e){this.id=fw++,this.code=e,this.usedTimes=0}}function gw(n,e,t,i,s,o,r){const a=new Yl,c=new pw,l=new Set,u=[],d=s.logarithmicDepthBuffer,h=s.vertexTextures;let f=s.precision;const p={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distanceRGBA",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function y(S){return l.add(S),S===0?"uv":`uv${S}`}function g(S,M,R,N,k){const V=N.fog,$=k.geometry,z=S.isMeshStandardMaterial?N.environment:null,O=(S.isMeshStandardMaterial?t:e).get(S.envMap||z),W=O&&O.mapping===Sa?O.image.height:null,le=p[S.type];S.precision!==null&&(f=s.getMaxPrecision(S.precision),f!==S.precision&&console.warn("THREE.WebGLProgram.getParameters:",S.precision,"not supported, using",f,"instead."));const ae=$.morphAttributes.position||$.morphAttributes.normal||$.morphAttributes.color,ge=ae!==void 0?ae.length:0;let Fe=0;$.morphAttributes.position!==void 0&&(Fe=1),$.morphAttributes.normal!==void 0&&(Fe=2),$.morphAttributes.color!==void 0&&(Fe=3);let je,ee,ue,Ee;if(le){const dt=Vn[le];je=dt.vertexShader,ee=dt.fragmentShader}else je=S.vertexShader,ee=S.fragmentShader,c.update(S),ue=c.getVertexShaderID(S),Ee=c.getFragmentShaderID(S);const ve=n.getRenderTarget(),Ie=n.state.buffers.depth.getReversed(),nt=k.isInstancedMesh===!0,He=k.isBatchedMesh===!0,rt=!!S.map,mt=!!S.matcap,at=!!O,D=!!S.aoMap,Tt=!!S.lightMap,se=!!S.bumpMap,re=!!S.normalMap,Q=!!S.displacementMap,ye=!!S.emissiveMap,ne=!!S.metalnessMap,P=!!S.roughnessMap,T=S.anisotropy>0,F=S.clearcoat>0,J=S.dispersion>0,te=S.iridescence>0,j=S.sheen>0,Re=S.transmission>0,me=T&&!!S.anisotropyMap,Ae=F&&!!S.clearcoatMap,ct=F&&!!S.clearcoatNormalMap,fe=F&&!!S.clearcoatRoughnessMap,Pe=te&&!!S.iridescenceMap,Ge=te&&!!S.iridescenceThicknessMap,Ve=j&&!!S.sheenColorMap,Ce=j&&!!S.sheenRoughnessMap,lt=!!S.specularMap,qe=!!S.specularColorMap,bt=!!S.specularIntensityMap,B=Re&&!!S.transmissionMap,Se=Re&&!!S.thicknessMap,K=!!S.gradientMap,oe=!!S.alphaMap,Te=S.alphaTest>0,xe=!!S.alphaHash,Xe=!!S.extensions;let Ct=Ri;S.toneMapped&&(ve===null||ve.isXRRenderTarget===!0)&&(Ct=n.toneMapping);const Xt={shaderID:le,shaderType:S.type,shaderName:S.name,vertexShader:je,fragmentShader:ee,defines:S.defines,customVertexShaderID:ue,customFragmentShaderID:Ee,isRawShaderMaterial:S.isRawShaderMaterial===!0,glslVersion:S.glslVersion,precision:f,batching:He,batchingColor:He&&k._colorsTexture!==null,instancing:nt,instancingColor:nt&&k.instanceColor!==null,instancingMorph:nt&&k.morphTexture!==null,supportsVertexTextures:h,outputColorSpace:ve===null?n.outputColorSpace:ve.isXRRenderTarget===!0?ve.texture.colorSpace:Xs,alphaToCoverage:!!S.alphaToCoverage,map:rt,matcap:mt,envMap:at,envMapMode:at&&O.mapping,envMapCubeUVHeight:W,aoMap:D,lightMap:Tt,bumpMap:se,normalMap:re,displacementMap:h&&Q,emissiveMap:ye,normalMapObjectSpace:re&&S.normalMapType===db,normalMapTangentSpace:re&&S.normalMapType===Jf,metalnessMap:ne,roughnessMap:P,anisotropy:T,anisotropyMap:me,clearcoat:F,clearcoatMap:Ae,clearcoatNormalMap:ct,clearcoatRoughnessMap:fe,dispersion:J,iridescence:te,iridescenceMap:Pe,iridescenceThicknessMap:Ge,sheen:j,sheenColorMap:Ve,sheenRoughnessMap:Ce,specularMap:lt,specularColorMap:qe,specularIntensityMap:bt,transmission:Re,transmissionMap:B,thicknessMap:Se,gradientMap:K,opaque:S.transparent===!1&&S.blending===Us&&S.alphaToCoverage===!1,alphaMap:oe,alphaTest:Te,alphaHash:xe,combine:S.combine,mapUv:rt&&y(S.map.channel),aoMapUv:D&&y(S.aoMap.channel),lightMapUv:Tt&&y(S.lightMap.channel),bumpMapUv:se&&y(S.bumpMap.channel),normalMapUv:re&&y(S.normalMap.channel),displacementMapUv:Q&&y(S.displacementMap.channel),emissiveMapUv:ye&&y(S.emissiveMap.channel),metalnessMapUv:ne&&y(S.metalnessMap.channel),roughnessMapUv:P&&y(S.roughnessMap.channel),anisotropyMapUv:me&&y(S.anisotropyMap.channel),clearcoatMapUv:Ae&&y(S.clearcoatMap.channel),clearcoatNormalMapUv:ct&&y(S.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:fe&&y(S.clearcoatRoughnessMap.channel),iridescenceMapUv:Pe&&y(S.iridescenceMap.channel),iridescenceThicknessMapUv:Ge&&y(S.iridescenceThicknessMap.channel),sheenColorMapUv:Ve&&y(S.sheenColorMap.channel),sheenRoughnessMapUv:Ce&&y(S.sheenRoughnessMap.channel),specularMapUv:lt&&y(S.specularMap.channel),specularColorMapUv:qe&&y(S.specularColorMap.channel),specularIntensityMapUv:bt&&y(S.specularIntensityMap.channel),transmissionMapUv:B&&y(S.transmissionMap.channel),thicknessMapUv:Se&&y(S.thicknessMap.channel),alphaMapUv:oe&&y(S.alphaMap.channel),vertexTangents:!!$.attributes.tangent&&(re||T),vertexColors:S.vertexColors,vertexAlphas:S.vertexColors===!0&&!!$.attributes.color&&$.attributes.color.itemSize===4,pointsUvs:k.isPoints===!0&&!!$.attributes.uv&&(rt||oe),fog:!!V,useFog:S.fog===!0,fogExp2:!!V&&V.isFogExp2,flatShading:S.flatShading===!0,sizeAttenuation:S.sizeAttenuation===!0,logarithmicDepthBuffer:d,reverseDepthBuffer:Ie,skinning:k.isSkinnedMesh===!0,morphTargets:$.morphAttributes.position!==void 0,morphNormals:$.morphAttributes.normal!==void 0,morphColors:$.morphAttributes.color!==void 0,morphTargetsCount:ge,morphTextureStride:Fe,numDirLights:M.directional.length,numPointLights:M.point.length,numSpotLights:M.spot.length,numSpotLightMaps:M.spotLightMap.length,numRectAreaLights:M.rectArea.length,numHemiLights:M.hemi.length,numDirLightShadows:M.directionalShadowMap.length,numPointLightShadows:M.pointShadowMap.length,numSpotLightShadows:M.spotShadowMap.length,numSpotLightShadowsWithMaps:M.numSpotLightShadowsWithMaps,numLightProbes:M.numLightProbes,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:S.dithering,shadowMapEnabled:n.shadowMap.enabled&&R.length>0,shadowMapType:n.shadowMap.type,toneMapping:Ct,decodeVideoTexture:rt&&S.map.isVideoTexture===!0&&pt.getTransfer(S.map.colorSpace)===xt,decodeVideoTextureEmissive:ye&&S.emissiveMap.isVideoTexture===!0&&pt.getTransfer(S.emissiveMap.colorSpace)===xt,premultipliedAlpha:S.premultipliedAlpha,doubleSided:S.side===Je,flipSided:S.side===on,useDepthPacking:S.depthPacking>=0,depthPacking:S.depthPacking||0,index0AttributeName:S.index0AttributeName,extensionClipCullDistance:Xe&&S.extensions.clipCullDistance===!0&&i.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Xe&&S.extensions.multiDraw===!0||He)&&i.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:i.has("KHR_parallel_shader_compile"),customProgramCacheKey:S.customProgramCacheKey()};return Xt.vertexUv1s=l.has(1),Xt.vertexUv2s=l.has(2),Xt.vertexUv3s=l.has(3),l.clear(),Xt}function m(S){const M=[];if(S.shaderID?M.push(S.shaderID):(M.push(S.customVertexShaderID),M.push(S.customFragmentShaderID)),S.defines!==void 0)for(const R in S.defines)M.push(R),M.push(S.defines[R]);return S.isRawShaderMaterial===!1&&(_(M,S),b(M,S),M.push(n.outputColorSpace)),M.push(S.customProgramCacheKey),M.join()}function _(S,M){S.push(M.precision),S.push(M.outputColorSpace),S.push(M.envMapMode),S.push(M.envMapCubeUVHeight),S.push(M.mapUv),S.push(M.alphaMapUv),S.push(M.lightMapUv),S.push(M.aoMapUv),S.push(M.bumpMapUv),S.push(M.normalMapUv),S.push(M.displacementMapUv),S.push(M.emissiveMapUv),S.push(M.metalnessMapUv),S.push(M.roughnessMapUv),S.push(M.anisotropyMapUv),S.push(M.clearcoatMapUv),S.push(M.clearcoatNormalMapUv),S.push(M.clearcoatRoughnessMapUv),S.push(M.iridescenceMapUv),S.push(M.iridescenceThicknessMapUv),S.push(M.sheenColorMapUv),S.push(M.sheenRoughnessMapUv),S.push(M.specularMapUv),S.push(M.specularColorMapUv),S.push(M.specularIntensityMapUv),S.push(M.transmissionMapUv),S.push(M.thicknessMapUv),S.push(M.combine),S.push(M.fogExp2),S.push(M.sizeAttenuation),S.push(M.morphTargetsCount),S.push(M.morphAttributeCount),S.push(M.numDirLights),S.push(M.numPointLights),S.push(M.numSpotLights),S.push(M.numSpotLightMaps),S.push(M.numHemiLights),S.push(M.numRectAreaLights),S.push(M.numDirLightShadows),S.push(M.numPointLightShadows),S.push(M.numSpotLightShadows),S.push(M.numSpotLightShadowsWithMaps),S.push(M.numLightProbes),S.push(M.shadowMapType),S.push(M.toneMapping),S.push(M.numClippingPlanes),S.push(M.numClipIntersection),S.push(M.depthPacking)}function b(S,M){a.disableAll(),M.supportsVertexTextures&&a.enable(0),M.instancing&&a.enable(1),M.instancingColor&&a.enable(2),M.instancingMorph&&a.enable(3),M.matcap&&a.enable(4),M.envMap&&a.enable(5),M.normalMapObjectSpace&&a.enable(6),M.normalMapTangentSpace&&a.enable(7),M.clearcoat&&a.enable(8),M.iridescence&&a.enable(9),M.alphaTest&&a.enable(10),M.vertexColors&&a.enable(11),M.vertexAlphas&&a.enable(12),M.vertexUv1s&&a.enable(13),M.vertexUv2s&&a.enable(14),M.vertexUv3s&&a.enable(15),M.vertexTangents&&a.enable(16),M.anisotropy&&a.enable(17),M.alphaHash&&a.enable(18),M.batching&&a.enable(19),M.dispersion&&a.enable(20),M.batchingColor&&a.enable(21),S.push(a.mask),a.disableAll(),M.fog&&a.enable(0),M.useFog&&a.enable(1),M.flatShading&&a.enable(2),M.logarithmicDepthBuffer&&a.enable(3),M.reverseDepthBuffer&&a.enable(4),M.skinning&&a.enable(5),M.morphTargets&&a.enable(6),M.morphNormals&&a.enable(7),M.morphColors&&a.enable(8),M.premultipliedAlpha&&a.enable(9),M.shadowMapEnabled&&a.enable(10),M.doubleSided&&a.enable(11),M.flipSided&&a.enable(12),M.useDepthPacking&&a.enable(13),M.dithering&&a.enable(14),M.transmission&&a.enable(15),M.sheen&&a.enable(16),M.opaque&&a.enable(17),M.pointsUvs&&a.enable(18),M.decodeVideoTexture&&a.enable(19),M.decodeVideoTextureEmissive&&a.enable(20),M.alphaToCoverage&&a.enable(21),S.push(a.mask)}function v(S){const M=p[S.type];let R;if(M){const N=Vn[M];R=ox.clone(N.uniforms)}else R=S.uniforms;return R}function w(S,M){let R;for(let N=0,k=u.length;N<k;N++){const V=u[N];if(V.cacheKey===M){R=V,++R.usedTimes;break}}return R===void 0&&(R=new dw(n,M,S,o),u.push(R)),R}function x(S){if(--S.usedTimes===0){const M=u.indexOf(S);u[M]=u[u.length-1],u.pop(),S.destroy()}}function E(S){c.remove(S)}function A(){c.dispose()}return{getParameters:g,getProgramCacheKey:m,getUniforms:v,acquireProgram:w,releaseProgram:x,releaseShaderCache:E,programs:u,dispose:A}}function vw(){let n=new WeakMap;function e(r){return n.has(r)}function t(r){let a=n.get(r);return a===void 0&&(a={},n.set(r,a)),a}function i(r){n.delete(r)}function s(r,a,c){n.get(r)[a]=c}function o(){n=new WeakMap}return{has:e,get:t,remove:i,update:s,dispose:o}}function yw(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.z!==e.z?n.z-e.z:n.id-e.id}function rd(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function ad(){const n=[];let e=0;const t=[],i=[],s=[];function o(){e=0,t.length=0,i.length=0,s.length=0}function r(d,h,f,p,y,g){let m=n[e];return m===void 0?(m={id:d.id,object:d,geometry:h,material:f,groupOrder:p,renderOrder:d.renderOrder,z:y,group:g},n[e]=m):(m.id=d.id,m.object=d,m.geometry=h,m.material=f,m.groupOrder=p,m.renderOrder=d.renderOrder,m.z=y,m.group=g),e++,m}function a(d,h,f,p,y,g){const m=r(d,h,f,p,y,g);f.transmission>0?i.push(m):f.transparent===!0?s.push(m):t.push(m)}function c(d,h,f,p,y,g){const m=r(d,h,f,p,y,g);f.transmission>0?i.unshift(m):f.transparent===!0?s.unshift(m):t.unshift(m)}function l(d,h){t.length>1&&t.sort(d||yw),i.length>1&&i.sort(h||rd),s.length>1&&s.sort(h||rd)}function u(){for(let d=e,h=n.length;d<h;d++){const f=n[d];if(f.id===null)break;f.id=null,f.object=null,f.geometry=null,f.material=null,f.group=null}}return{opaque:t,transmissive:i,transparent:s,init:o,push:a,unshift:c,finish:u,sort:l}}function _w(){let n=new WeakMap;function e(i,s){const o=n.get(i);let r;return o===void 0?(r=new ad,n.set(i,[r])):s>=o.length?(r=new ad,o.push(r)):r=o[s],r}function t(){n=new WeakMap}return{get:e,dispose:t}}function bw(){const n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={direction:new L,color:new Ze};break;case"SpotLight":t={position:new L,direction:new L,color:new Ze,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new L,color:new Ze,distance:0,decay:0};break;case"HemisphereLight":t={direction:new L,skyColor:new Ze,groundColor:new Ze};break;case"RectAreaLight":t={color:new Ze,position:new L,halfWidth:new L,halfHeight:new L};break}return n[e.id]=t,t}}}function xw(){const n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new he};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new he};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new he,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}let Sw=0;function Mw(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function Tw(n){const e=new bw,t=xw(),i={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let l=0;l<9;l++)i.probe.push(new L);const s=new L,o=new Mt,r=new Mt;function a(l){let u=0,d=0,h=0;for(let S=0;S<9;S++)i.probe[S].set(0,0,0);let f=0,p=0,y=0,g=0,m=0,_=0,b=0,v=0,w=0,x=0,E=0;l.sort(Mw);for(let S=0,M=l.length;S<M;S++){const R=l[S],N=R.color,k=R.intensity,V=R.distance,$=R.shadow&&R.shadow.map?R.shadow.map.texture:null;if(R.isAmbientLight)u+=N.r*k,d+=N.g*k,h+=N.b*k;else if(R.isLightProbe){for(let z=0;z<9;z++)i.probe[z].addScaledVector(R.sh.coefficients[z],k);E++}else if(R.isDirectionalLight){const z=e.get(R);if(z.color.copy(R.color).multiplyScalar(R.intensity),R.castShadow){const O=R.shadow,W=t.get(R);W.shadowIntensity=O.intensity,W.shadowBias=O.bias,W.shadowNormalBias=O.normalBias,W.shadowRadius=O.radius,W.shadowMapSize=O.mapSize,i.directionalShadow[f]=W,i.directionalShadowMap[f]=$,i.directionalShadowMatrix[f]=R.shadow.matrix,_++}i.directional[f]=z,f++}else if(R.isSpotLight){const z=e.get(R);z.position.setFromMatrixPosition(R.matrixWorld),z.color.copy(N).multiplyScalar(k),z.distance=V,z.coneCos=Math.cos(R.angle),z.penumbraCos=Math.cos(R.angle*(1-R.penumbra)),z.decay=R.decay,i.spot[y]=z;const O=R.shadow;if(R.map&&(i.spotLightMap[w]=R.map,w++,O.updateMatrices(R),R.castShadow&&x++),i.spotLightMatrix[y]=O.matrix,R.castShadow){const W=t.get(R);W.shadowIntensity=O.intensity,W.shadowBias=O.bias,W.shadowNormalBias=O.normalBias,W.shadowRadius=O.radius,W.shadowMapSize=O.mapSize,i.spotShadow[y]=W,i.spotShadowMap[y]=$,v++}y++}else if(R.isRectAreaLight){const z=e.get(R);z.color.copy(N).multiplyScalar(k),z.halfWidth.set(R.width*.5,0,0),z.halfHeight.set(0,R.height*.5,0),i.rectArea[g]=z,g++}else if(R.isPointLight){const z=e.get(R);if(z.color.copy(R.color).multiplyScalar(R.intensity),z.distance=R.distance,z.decay=R.decay,R.castShadow){const O=R.shadow,W=t.get(R);W.shadowIntensity=O.intensity,W.shadowBias=O.bias,W.shadowNormalBias=O.normalBias,W.shadowRadius=O.radius,W.shadowMapSize=O.mapSize,W.shadowCameraNear=O.camera.near,W.shadowCameraFar=O.camera.far,i.pointShadow[p]=W,i.pointShadowMap[p]=$,i.pointShadowMatrix[p]=R.shadow.matrix,b++}i.point[p]=z,p++}else if(R.isHemisphereLight){const z=e.get(R);z.skyColor.copy(R.color).multiplyScalar(k),z.groundColor.copy(R.groundColor).multiplyScalar(k),i.hemi[m]=z,m++}}g>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=be.LTC_FLOAT_1,i.rectAreaLTC2=be.LTC_FLOAT_2):(i.rectAreaLTC1=be.LTC_HALF_1,i.rectAreaLTC2=be.LTC_HALF_2)),i.ambient[0]=u,i.ambient[1]=d,i.ambient[2]=h;const A=i.hash;(A.directionalLength!==f||A.pointLength!==p||A.spotLength!==y||A.rectAreaLength!==g||A.hemiLength!==m||A.numDirectionalShadows!==_||A.numPointShadows!==b||A.numSpotShadows!==v||A.numSpotMaps!==w||A.numLightProbes!==E)&&(i.directional.length=f,i.spot.length=y,i.rectArea.length=g,i.point.length=p,i.hemi.length=m,i.directionalShadow.length=_,i.directionalShadowMap.length=_,i.pointShadow.length=b,i.pointShadowMap.length=b,i.spotShadow.length=v,i.spotShadowMap.length=v,i.directionalShadowMatrix.length=_,i.pointShadowMatrix.length=b,i.spotLightMatrix.length=v+w-x,i.spotLightMap.length=w,i.numSpotLightShadowsWithMaps=x,i.numLightProbes=E,A.directionalLength=f,A.pointLength=p,A.spotLength=y,A.rectAreaLength=g,A.hemiLength=m,A.numDirectionalShadows=_,A.numPointShadows=b,A.numSpotShadows=v,A.numSpotMaps=w,A.numLightProbes=E,i.version=Sw++)}function c(l,u){let d=0,h=0,f=0,p=0,y=0;const g=u.matrixWorldInverse;for(let m=0,_=l.length;m<_;m++){const b=l[m];if(b.isDirectionalLight){const v=i.directional[d];v.direction.setFromMatrixPosition(b.matrixWorld),s.setFromMatrixPosition(b.target.matrixWorld),v.direction.sub(s),v.direction.transformDirection(g),d++}else if(b.isSpotLight){const v=i.spot[f];v.position.setFromMatrixPosition(b.matrixWorld),v.position.applyMatrix4(g),v.direction.setFromMatrixPosition(b.matrixWorld),s.setFromMatrixPosition(b.target.matrixWorld),v.direction.sub(s),v.direction.transformDirection(g),f++}else if(b.isRectAreaLight){const v=i.rectArea[p];v.position.setFromMatrixPosition(b.matrixWorld),v.position.applyMatrix4(g),r.identity(),o.copy(b.matrixWorld),o.premultiply(g),r.extractRotation(o),v.halfWidth.set(b.width*.5,0,0),v.halfHeight.set(0,b.height*.5,0),v.halfWidth.applyMatrix4(r),v.halfHeight.applyMatrix4(r),p++}else if(b.isPointLight){const v=i.point[h];v.position.setFromMatrixPosition(b.matrixWorld),v.position.applyMatrix4(g),h++}else if(b.isHemisphereLight){const v=i.hemi[y];v.direction.setFromMatrixPosition(b.matrixWorld),v.direction.transformDirection(g),y++}}}return{setup:a,setupView:c,state:i}}function cd(n){const e=new Tw(n),t=[],i=[];function s(u){l.camera=u,t.length=0,i.length=0}function o(u){t.push(u)}function r(u){i.push(u)}function a(){e.setup(t)}function c(u){e.setupView(t,u)}const l={lightsArray:t,shadowsArray:i,camera:null,lights:e,transmissionRenderTarget:{}};return{init:s,state:l,setupLights:a,setupLightsView:c,pushLight:o,pushShadow:r}}function ww(n){let e=new WeakMap;function t(s,o=0){const r=e.get(s);let a;return r===void 0?(a=new cd(n),e.set(s,[a])):o>=r.length?(a=new cd(n),r.push(a)):a=r[o],a}function i(){e=new WeakMap}return{get:t,dispose:i}}const Ew=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,Aw=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
#include <packing>
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = unpackRGBATo2Half( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ) );
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = unpackRGBAToDepth( texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ) );
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( squared_mean - mean * mean );
	gl_FragColor = pack2HalfToRGBA( vec2( mean, std_dev ) );
}`;function Cw(n,e,t){let i=new Kl;const s=new he,o=new he,r=new Ot,a=new jx({depthPacking:hb}),c=new Yx,l={},u=t.maxTextureSize,d={[ki]:on,[on]:ki,[Je]:Je},h=new fi({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new he},radius:{value:4}},vertexShader:Ew,fragmentShader:Aw}),f=h.clone();f.defines.HORIZONTAL_PASS=1;const p=new At;p.setAttribute("position",new vn(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));const y=new U(p,h),g=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Fl;let m=this.type;this.render=function(x,E,A){if(g.enabled===!1||g.autoUpdate===!1&&g.needsUpdate===!1||x.length===0)return;const S=n.getRenderTarget(),M=n.getActiveCubeFace(),R=n.getActiveMipmapLevel(),N=n.state;N.setBlending(Pi),N.buffers.color.setClear(1,1,1,1),N.buffers.depth.setTest(!0),N.setScissorTest(!1);const k=m!==si&&this.type===si,V=m===si&&this.type!==si;for(let $=0,z=x.length;$<z;$++){const O=x[$],W=O.shadow;if(W===void 0){console.warn("THREE.WebGLShadowMap:",O,"has no shadow.");continue}if(W.autoUpdate===!1&&W.needsUpdate===!1)continue;s.copy(W.mapSize);const le=W.getFrameExtents();if(s.multiply(le),o.copy(W.mapSize),(s.x>u||s.y>u)&&(s.x>u&&(o.x=Math.floor(u/le.x),s.x=o.x*le.x,W.mapSize.x=o.x),s.y>u&&(o.y=Math.floor(u/le.y),s.y=o.y*le.y,W.mapSize.y=o.y)),W.map===null||k===!0||V===!0){const ge=this.type!==si?{minFilter:Hn,magFilter:Hn}:{};W.map!==null&&W.map.dispose(),W.map=new ns(s.x,s.y,ge),W.map.texture.name=O.name+".shadowMap",W.camera.updateProjectionMatrix()}n.setRenderTarget(W.map),n.clear();const ae=W.getViewportCount();for(let ge=0;ge<ae;ge++){const Fe=W.getViewport(ge);r.set(o.x*Fe.x,o.y*Fe.y,o.x*Fe.z,o.y*Fe.w),N.viewport(r),W.updateMatrices(O,ge),i=W.getFrustum(),v(E,A,W.camera,O,this.type)}W.isPointLightShadow!==!0&&this.type===si&&_(W,A),W.needsUpdate=!1}m=this.type,g.needsUpdate=!1,n.setRenderTarget(S,M,R)};function _(x,E){const A=e.update(y);h.defines.VSM_SAMPLES!==x.blurSamples&&(h.defines.VSM_SAMPLES=x.blurSamples,f.defines.VSM_SAMPLES=x.blurSamples,h.needsUpdate=!0,f.needsUpdate=!0),x.mapPass===null&&(x.mapPass=new ns(s.x,s.y)),h.uniforms.shadow_pass.value=x.map.texture,h.uniforms.resolution.value=x.mapSize,h.uniforms.radius.value=x.radius,n.setRenderTarget(x.mapPass),n.clear(),n.renderBufferDirect(E,null,A,h,y,null),f.uniforms.shadow_pass.value=x.mapPass.texture,f.uniforms.resolution.value=x.mapSize,f.uniforms.radius.value=x.radius,n.setRenderTarget(x.map),n.clear(),n.renderBufferDirect(E,null,A,f,y,null)}function b(x,E,A,S){let M=null;const R=A.isPointLight===!0?x.customDistanceMaterial:x.customDepthMaterial;if(R!==void 0)M=R;else if(M=A.isPointLight===!0?c:a,n.localClippingEnabled&&E.clipShadows===!0&&Array.isArray(E.clippingPlanes)&&E.clippingPlanes.length!==0||E.displacementMap&&E.displacementScale!==0||E.alphaMap&&E.alphaTest>0||E.map&&E.alphaTest>0){const N=M.uuid,k=E.uuid;let V=l[N];V===void 0&&(V={},l[N]=V);let $=V[k];$===void 0&&($=M.clone(),V[k]=$,E.addEventListener("dispose",w)),M=$}if(M.visible=E.visible,M.wireframe=E.wireframe,S===si?M.side=E.shadowSide!==null?E.shadowSide:E.side:M.side=E.shadowSide!==null?E.shadowSide:d[E.side],M.alphaMap=E.alphaMap,M.alphaTest=E.alphaTest,M.map=E.map,M.clipShadows=E.clipShadows,M.clippingPlanes=E.clippingPlanes,M.clipIntersection=E.clipIntersection,M.displacementMap=E.displacementMap,M.displacementScale=E.displacementScale,M.displacementBias=E.displacementBias,M.wireframeLinewidth=E.wireframeLinewidth,M.linewidth=E.linewidth,A.isPointLight===!0&&M.isMeshDistanceMaterial===!0){const N=n.properties.get(M);N.light=A}return M}function v(x,E,A,S,M){if(x.visible===!1)return;if(x.layers.test(E.layers)&&(x.isMesh||x.isLine||x.isPoints)&&(x.castShadow||x.receiveShadow&&M===si)&&(!x.frustumCulled||i.intersectsObject(x))){x.modelViewMatrix.multiplyMatrices(A.matrixWorldInverse,x.matrixWorld);const k=e.update(x),V=x.material;if(Array.isArray(V)){const $=k.groups;for(let z=0,O=$.length;z<O;z++){const W=$[z],le=V[W.materialIndex];if(le&&le.visible){const ae=b(x,le,S,M);x.onBeforeShadow(n,x,E,A,k,ae,W),n.renderBufferDirect(A,null,k,ae,x,W),x.onAfterShadow(n,x,E,A,k,ae,W)}}}else if(V.visible){const $=b(x,V,S,M);x.onBeforeShadow(n,x,E,A,k,$,null),n.renderBufferDirect(A,null,k,$,x,null),x.onAfterShadow(n,x,E,A,k,$,null)}}const N=x.children;for(let k=0,V=N.length;k<V;k++)v(N[k],E,A,S,M)}function w(x){x.target.removeEventListener("dispose",w);for(const A in l){const S=l[A],M=x.target.uuid;M in S&&(S[M].dispose(),delete S[M])}}}const Pw={[kc]:Nc,[Uc]:zc,[Bc]:Fc,[Ws]:Oc,[Nc]:kc,[zc]:Uc,[Fc]:Bc,[Oc]:Ws};function Rw(n,e){function t(){let B=!1;const Se=new Ot;let K=null;const oe=new Ot(0,0,0,0);return{setMask:function(Te){K!==Te&&!B&&(n.colorMask(Te,Te,Te,Te),K=Te)},setLocked:function(Te){B=Te},setClear:function(Te,xe,Xe,Ct,Xt){Xt===!0&&(Te*=Ct,xe*=Ct,Xe*=Ct),Se.set(Te,xe,Xe,Ct),oe.equals(Se)===!1&&(n.clearColor(Te,xe,Xe,Ct),oe.copy(Se))},reset:function(){B=!1,K=null,oe.set(-1,0,0,0)}}}function i(){let B=!1,Se=!1,K=null,oe=null,Te=null;return{setReversed:function(xe){if(Se!==xe){const Xe=e.get("EXT_clip_control");xe?Xe.clipControlEXT(Xe.LOWER_LEFT_EXT,Xe.ZERO_TO_ONE_EXT):Xe.clipControlEXT(Xe.LOWER_LEFT_EXT,Xe.NEGATIVE_ONE_TO_ONE_EXT),Se=xe;const Ct=Te;Te=null,this.setClear(Ct)}},getReversed:function(){return Se},setTest:function(xe){xe?ve(n.DEPTH_TEST):Ie(n.DEPTH_TEST)},setMask:function(xe){K!==xe&&!B&&(n.depthMask(xe),K=xe)},setFunc:function(xe){if(Se&&(xe=Pw[xe]),oe!==xe){switch(xe){case kc:n.depthFunc(n.NEVER);break;case Nc:n.depthFunc(n.ALWAYS);break;case Uc:n.depthFunc(n.LESS);break;case Ws:n.depthFunc(n.LEQUAL);break;case Bc:n.depthFunc(n.EQUAL);break;case Oc:n.depthFunc(n.GEQUAL);break;case zc:n.depthFunc(n.GREATER);break;case Fc:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}oe=xe}},setLocked:function(xe){B=xe},setClear:function(xe){Te!==xe&&(Se&&(xe=1-xe),n.clearDepth(xe),Te=xe)},reset:function(){B=!1,K=null,oe=null,Te=null,Se=!1}}}function s(){let B=!1,Se=null,K=null,oe=null,Te=null,xe=null,Xe=null,Ct=null,Xt=null;return{setTest:function(dt){B||(dt?ve(n.STENCIL_TEST):Ie(n.STENCIL_TEST))},setMask:function(dt){Se!==dt&&!B&&(n.stencilMask(dt),Se=dt)},setFunc:function(dt,_n,Dn){(K!==dt||oe!==_n||Te!==Dn)&&(n.stencilFunc(dt,_n,Dn),K=dt,oe=_n,Te=Dn)},setOp:function(dt,_n,Dn){(xe!==dt||Xe!==_n||Ct!==Dn)&&(n.stencilOp(dt,_n,Dn),xe=dt,Xe=_n,Ct=Dn)},setLocked:function(dt){B=dt},setClear:function(dt){Xt!==dt&&(n.clearStencil(dt),Xt=dt)},reset:function(){B=!1,Se=null,K=null,oe=null,Te=null,xe=null,Xe=null,Ct=null,Xt=null}}}const o=new t,r=new i,a=new s,c=new WeakMap,l=new WeakMap;let u={},d={},h=new WeakMap,f=[],p=null,y=!1,g=null,m=null,_=null,b=null,v=null,w=null,x=null,E=new Ze(0,0,0),A=0,S=!1,M=null,R=null,N=null,k=null,V=null;const $=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS);let z=!1,O=0;const W=n.getParameter(n.VERSION);W.indexOf("WebGL")!==-1?(O=parseFloat(/^WebGL (\d)/.exec(W)[1]),z=O>=1):W.indexOf("OpenGL ES")!==-1&&(O=parseFloat(/^OpenGL ES (\d)/.exec(W)[1]),z=O>=2);let le=null,ae={};const ge=n.getParameter(n.SCISSOR_BOX),Fe=n.getParameter(n.VIEWPORT),je=new Ot().fromArray(ge),ee=new Ot().fromArray(Fe);function ue(B,Se,K,oe){const Te=new Uint8Array(4),xe=n.createTexture();n.bindTexture(B,xe),n.texParameteri(B,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(B,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Xe=0;Xe<K;Xe++)B===n.TEXTURE_3D||B===n.TEXTURE_2D_ARRAY?n.texImage3D(Se,0,n.RGBA,1,1,oe,0,n.RGBA,n.UNSIGNED_BYTE,Te):n.texImage2D(Se+Xe,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Te);return xe}const Ee={};Ee[n.TEXTURE_2D]=ue(n.TEXTURE_2D,n.TEXTURE_2D,1),Ee[n.TEXTURE_CUBE_MAP]=ue(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),Ee[n.TEXTURE_2D_ARRAY]=ue(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),Ee[n.TEXTURE_3D]=ue(n.TEXTURE_3D,n.TEXTURE_3D,1,1),o.setClear(0,0,0,1),r.setClear(1),a.setClear(0),ve(n.DEPTH_TEST),r.setFunc(Ws),se(!1),re(Ku),ve(n.CULL_FACE),D(Pi);function ve(B){u[B]!==!0&&(n.enable(B),u[B]=!0)}function Ie(B){u[B]!==!1&&(n.disable(B),u[B]=!1)}function nt(B,Se){return d[B]!==Se?(n.bindFramebuffer(B,Se),d[B]=Se,B===n.DRAW_FRAMEBUFFER&&(d[n.FRAMEBUFFER]=Se),B===n.FRAMEBUFFER&&(d[n.DRAW_FRAMEBUFFER]=Se),!0):!1}function He(B,Se){let K=f,oe=!1;if(B){K=h.get(Se),K===void 0&&(K=[],h.set(Se,K));const Te=B.textures;if(K.length!==Te.length||K[0]!==n.COLOR_ATTACHMENT0){for(let xe=0,Xe=Te.length;xe<Xe;xe++)K[xe]=n.COLOR_ATTACHMENT0+xe;K.length=Te.length,oe=!0}}else K[0]!==n.BACK&&(K[0]=n.BACK,oe=!0);oe&&n.drawBuffers(K)}function rt(B){return p!==B?(n.useProgram(B),p=B,!0):!1}const mt={[qi]:n.FUNC_ADD,[O_]:n.FUNC_SUBTRACT,[z_]:n.FUNC_REVERSE_SUBTRACT};mt[F_]=n.MIN,mt[H_]=n.MAX;const at={[G_]:n.ZERO,[V_]:n.ONE,[W_]:n.SRC_COLOR,[Ic]:n.SRC_ALPHA,[Y_]:n.SRC_ALPHA_SATURATE,[q_]:n.DST_COLOR,[Z_]:n.DST_ALPHA,[$_]:n.ONE_MINUS_SRC_COLOR,[Dc]:n.ONE_MINUS_SRC_ALPHA,[j_]:n.ONE_MINUS_DST_COLOR,[X_]:n.ONE_MINUS_DST_ALPHA,[J_]:n.CONSTANT_COLOR,[K_]:n.ONE_MINUS_CONSTANT_COLOR,[Q_]:n.CONSTANT_ALPHA,[eb]:n.ONE_MINUS_CONSTANT_ALPHA};function D(B,Se,K,oe,Te,xe,Xe,Ct,Xt,dt){if(B===Pi){y===!0&&(Ie(n.BLEND),y=!1);return}if(y===!1&&(ve(n.BLEND),y=!0),B!==B_){if(B!==g||dt!==S){if((m!==qi||v!==qi)&&(n.blendEquation(n.FUNC_ADD),m=qi,v=qi),dt)switch(B){case Us:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Qu:n.blendFunc(n.ONE,n.ONE);break;case eh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case th:n.blendFuncSeparate(n.ZERO,n.SRC_COLOR,n.ZERO,n.SRC_ALPHA);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}else switch(B){case Us:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Qu:n.blendFunc(n.SRC_ALPHA,n.ONE);break;case eh:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case th:n.blendFunc(n.ZERO,n.SRC_COLOR);break;default:console.error("THREE.WebGLState: Invalid blending: ",B);break}_=null,b=null,w=null,x=null,E.set(0,0,0),A=0,g=B,S=dt}return}Te=Te||Se,xe=xe||K,Xe=Xe||oe,(Se!==m||Te!==v)&&(n.blendEquationSeparate(mt[Se],mt[Te]),m=Se,v=Te),(K!==_||oe!==b||xe!==w||Xe!==x)&&(n.blendFuncSeparate(at[K],at[oe],at[xe],at[Xe]),_=K,b=oe,w=xe,x=Xe),(Ct.equals(E)===!1||Xt!==A)&&(n.blendColor(Ct.r,Ct.g,Ct.b,Xt),E.copy(Ct),A=Xt),g=B,S=!1}function Tt(B,Se){B.side===Je?Ie(n.CULL_FACE):ve(n.CULL_FACE);let K=B.side===on;Se&&(K=!K),se(K),B.blending===Us&&B.transparent===!1?D(Pi):D(B.blending,B.blendEquation,B.blendSrc,B.blendDst,B.blendEquationAlpha,B.blendSrcAlpha,B.blendDstAlpha,B.blendColor,B.blendAlpha,B.premultipliedAlpha),r.setFunc(B.depthFunc),r.setTest(B.depthTest),r.setMask(B.depthWrite),o.setMask(B.colorWrite);const oe=B.stencilWrite;a.setTest(oe),oe&&(a.setMask(B.stencilWriteMask),a.setFunc(B.stencilFunc,B.stencilRef,B.stencilFuncMask),a.setOp(B.stencilFail,B.stencilZFail,B.stencilZPass)),ye(B.polygonOffset,B.polygonOffsetFactor,B.polygonOffsetUnits),B.alphaToCoverage===!0?ve(n.SAMPLE_ALPHA_TO_COVERAGE):Ie(n.SAMPLE_ALPHA_TO_COVERAGE)}function se(B){M!==B&&(B?n.frontFace(n.CW):n.frontFace(n.CCW),M=B)}function re(B){B!==N_?(ve(n.CULL_FACE),B!==R&&(B===Ku?n.cullFace(n.BACK):B===U_?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):Ie(n.CULL_FACE),R=B}function Q(B){B!==N&&(z&&n.lineWidth(B),N=B)}function ye(B,Se,K){B?(ve(n.POLYGON_OFFSET_FILL),(k!==Se||V!==K)&&(n.polygonOffset(Se,K),k=Se,V=K)):Ie(n.POLYGON_OFFSET_FILL)}function ne(B){B?ve(n.SCISSOR_TEST):Ie(n.SCISSOR_TEST)}function P(B){B===void 0&&(B=n.TEXTURE0+$-1),le!==B&&(n.activeTexture(B),le=B)}function T(B,Se,K){K===void 0&&(le===null?K=n.TEXTURE0+$-1:K=le);let oe=ae[K];oe===void 0&&(oe={type:void 0,texture:void 0},ae[K]=oe),(oe.type!==B||oe.texture!==Se)&&(le!==K&&(n.activeTexture(K),le=K),n.bindTexture(B,Se||Ee[B]),oe.type=B,oe.texture=Se)}function F(){const B=ae[le];B!==void 0&&B.type!==void 0&&(n.bindTexture(B.type,null),B.type=void 0,B.texture=void 0)}function J(){try{n.compressedTexImage2D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function te(){try{n.compressedTexImage3D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function j(){try{n.texSubImage2D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Re(){try{n.texSubImage3D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function me(){try{n.compressedTexSubImage2D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ae(){try{n.compressedTexSubImage3D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function ct(){try{n.texStorage2D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function fe(){try{n.texStorage3D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Pe(){try{n.texImage2D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ge(){try{n.texImage3D(...arguments)}catch(B){console.error("THREE.WebGLState:",B)}}function Ve(B){je.equals(B)===!1&&(n.scissor(B.x,B.y,B.z,B.w),je.copy(B))}function Ce(B){ee.equals(B)===!1&&(n.viewport(B.x,B.y,B.z,B.w),ee.copy(B))}function lt(B,Se){let K=l.get(Se);K===void 0&&(K=new WeakMap,l.set(Se,K));let oe=K.get(B);oe===void 0&&(oe=n.getUniformBlockIndex(Se,B.name),K.set(B,oe))}function qe(B,Se){const oe=l.get(Se).get(B);c.get(Se)!==oe&&(n.uniformBlockBinding(Se,oe,B.__bindingPointIndex),c.set(Se,oe))}function bt(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),r.setReversed(!1),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),u={},le=null,ae={},d={},h=new WeakMap,f=[],p=null,y=!1,g=null,m=null,_=null,b=null,v=null,w=null,x=null,E=new Ze(0,0,0),A=0,S=!1,M=null,R=null,N=null,k=null,V=null,je.set(0,0,n.canvas.width,n.canvas.height),ee.set(0,0,n.canvas.width,n.canvas.height),o.reset(),r.reset(),a.reset()}return{buffers:{color:o,depth:r,stencil:a},enable:ve,disable:Ie,bindFramebuffer:nt,drawBuffers:He,useProgram:rt,setBlending:D,setMaterial:Tt,setFlipSided:se,setCullFace:re,setLineWidth:Q,setPolygonOffset:ye,setScissorTest:ne,activeTexture:P,bindTexture:T,unbindTexture:F,compressedTexImage2D:J,compressedTexImage3D:te,texImage2D:Pe,texImage3D:Ge,updateUBOMapping:lt,uniformBlockBinding:qe,texStorage2D:ct,texStorage3D:fe,texSubImage2D:j,texSubImage3D:Re,compressedTexSubImage2D:me,compressedTexSubImage3D:Ae,scissor:Ve,viewport:Ce,reset:bt}}function Lw(n,e,t,i,s,o,r){const a=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,c=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),l=new he,u=new WeakMap;let d;const h=new WeakMap;let f=!1;try{f=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function p(P,T){return f?new OffscreenCanvas(P,T):fa("canvas")}function y(P,T,F){let J=1;const te=ne(P);if((te.width>F||te.height>F)&&(J=F/Math.max(te.width,te.height)),J<1)if(typeof HTMLImageElement<"u"&&P instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&P instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&P instanceof ImageBitmap||typeof VideoFrame<"u"&&P instanceof VideoFrame){const j=Math.floor(J*te.width),Re=Math.floor(J*te.height);d===void 0&&(d=p(j,Re));const me=T?p(j,Re):d;return me.width=j,me.height=Re,me.getContext("2d").drawImage(P,0,0,j,Re),console.warn("THREE.WebGLRenderer: Texture has been resized from ("+te.width+"x"+te.height+") to ("+j+"x"+Re+")."),me}else return"data"in P&&console.warn("THREE.WebGLRenderer: Image in DataTexture is too big ("+te.width+"x"+te.height+")."),P;return P}function g(P){return P.generateMipmaps}function m(P){n.generateMipmap(P)}function _(P){return P.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:P.isWebGL3DRenderTarget?n.TEXTURE_3D:P.isWebGLArrayRenderTarget||P.isCompressedArrayTexture?n.TEXTURE_2D_ARRAY:n.TEXTURE_2D}function b(P,T,F,J,te=!1){if(P!==null){if(n[P]!==void 0)return n[P];console.warn("THREE.WebGLRenderer: Attempt to use non-existing WebGL internal format '"+P+"'")}let j=T;if(T===n.RED&&(F===n.FLOAT&&(j=n.R32F),F===n.HALF_FLOAT&&(j=n.R16F),F===n.UNSIGNED_BYTE&&(j=n.R8)),T===n.RED_INTEGER&&(F===n.UNSIGNED_BYTE&&(j=n.R8UI),F===n.UNSIGNED_SHORT&&(j=n.R16UI),F===n.UNSIGNED_INT&&(j=n.R32UI),F===n.BYTE&&(j=n.R8I),F===n.SHORT&&(j=n.R16I),F===n.INT&&(j=n.R32I)),T===n.RG&&(F===n.FLOAT&&(j=n.RG32F),F===n.HALF_FLOAT&&(j=n.RG16F),F===n.UNSIGNED_BYTE&&(j=n.RG8)),T===n.RG_INTEGER&&(F===n.UNSIGNED_BYTE&&(j=n.RG8UI),F===n.UNSIGNED_SHORT&&(j=n.RG16UI),F===n.UNSIGNED_INT&&(j=n.RG32UI),F===n.BYTE&&(j=n.RG8I),F===n.SHORT&&(j=n.RG16I),F===n.INT&&(j=n.RG32I)),T===n.RGB_INTEGER&&(F===n.UNSIGNED_BYTE&&(j=n.RGB8UI),F===n.UNSIGNED_SHORT&&(j=n.RGB16UI),F===n.UNSIGNED_INT&&(j=n.RGB32UI),F===n.BYTE&&(j=n.RGB8I),F===n.SHORT&&(j=n.RGB16I),F===n.INT&&(j=n.RGB32I)),T===n.RGBA_INTEGER&&(F===n.UNSIGNED_BYTE&&(j=n.RGBA8UI),F===n.UNSIGNED_SHORT&&(j=n.RGBA16UI),F===n.UNSIGNED_INT&&(j=n.RGBA32UI),F===n.BYTE&&(j=n.RGBA8I),F===n.SHORT&&(j=n.RGBA16I),F===n.INT&&(j=n.RGBA32I)),T===n.RGB&&F===n.UNSIGNED_INT_5_9_9_9_REV&&(j=n.RGB9_E5),T===n.RGBA){const Re=te?ha:pt.getTransfer(J);F===n.FLOAT&&(j=n.RGBA32F),F===n.HALF_FLOAT&&(j=n.RGBA16F),F===n.UNSIGNED_BYTE&&(j=Re===xt?n.SRGB8_ALPHA8:n.RGBA8),F===n.UNSIGNED_SHORT_4_4_4_4&&(j=n.RGBA4),F===n.UNSIGNED_SHORT_5_5_5_1&&(j=n.RGB5_A1)}return(j===n.R16F||j===n.R32F||j===n.RG16F||j===n.RG32F||j===n.RGBA16F||j===n.RGBA32F)&&e.get("EXT_color_buffer_float"),j}function v(P,T){let F;return P?T===null||T===ts||T===Uo?F=n.DEPTH24_STENCIL8:T===ai?F=n.DEPTH32F_STENCIL8:T===No&&(F=n.DEPTH24_STENCIL8,console.warn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):T===null||T===ts||T===Uo?F=n.DEPTH_COMPONENT24:T===ai?F=n.DEPTH_COMPONENT32F:T===No&&(F=n.DEPTH_COMPONENT16),F}function w(P,T){return g(P)===!0||P.isFramebufferTexture&&P.minFilter!==Hn&&P.minFilter!==$n?Math.log2(Math.max(T.width,T.height))+1:P.mipmaps!==void 0&&P.mipmaps.length>0?P.mipmaps.length:P.isCompressedTexture&&Array.isArray(P.image)?T.mipmaps.length:1}function x(P){const T=P.target;T.removeEventListener("dispose",x),A(T),T.isVideoTexture&&u.delete(T)}function E(P){const T=P.target;T.removeEventListener("dispose",E),M(T)}function A(P){const T=i.get(P);if(T.__webglInit===void 0)return;const F=P.source,J=h.get(F);if(J){const te=J[T.__cacheKey];te.usedTimes--,te.usedTimes===0&&S(P),Object.keys(J).length===0&&h.delete(F)}i.remove(P)}function S(P){const T=i.get(P);n.deleteTexture(T.__webglTexture);const F=P.source,J=h.get(F);delete J[T.__cacheKey],r.memory.textures--}function M(P){const T=i.get(P);if(P.depthTexture&&(P.depthTexture.dispose(),i.remove(P.depthTexture)),P.isWebGLCubeRenderTarget)for(let J=0;J<6;J++){if(Array.isArray(T.__webglFramebuffer[J]))for(let te=0;te<T.__webglFramebuffer[J].length;te++)n.deleteFramebuffer(T.__webglFramebuffer[J][te]);else n.deleteFramebuffer(T.__webglFramebuffer[J]);T.__webglDepthbuffer&&n.deleteRenderbuffer(T.__webglDepthbuffer[J])}else{if(Array.isArray(T.__webglFramebuffer))for(let J=0;J<T.__webglFramebuffer.length;J++)n.deleteFramebuffer(T.__webglFramebuffer[J]);else n.deleteFramebuffer(T.__webglFramebuffer);if(T.__webglDepthbuffer&&n.deleteRenderbuffer(T.__webglDepthbuffer),T.__webglMultisampledFramebuffer&&n.deleteFramebuffer(T.__webglMultisampledFramebuffer),T.__webglColorRenderbuffer)for(let J=0;J<T.__webglColorRenderbuffer.length;J++)T.__webglColorRenderbuffer[J]&&n.deleteRenderbuffer(T.__webglColorRenderbuffer[J]);T.__webglDepthRenderbuffer&&n.deleteRenderbuffer(T.__webglDepthRenderbuffer)}const F=P.textures;for(let J=0,te=F.length;J<te;J++){const j=i.get(F[J]);j.__webglTexture&&(n.deleteTexture(j.__webglTexture),r.memory.textures--),i.remove(F[J])}i.remove(P)}let R=0;function N(){R=0}function k(){const P=R;return P>=s.maxTextures&&console.warn("THREE.WebGLTextures: Trying to use "+P+" texture units while this GPU supports only "+s.maxTextures),R+=1,P}function V(P){const T=[];return T.push(P.wrapS),T.push(P.wrapT),T.push(P.wrapR||0),T.push(P.magFilter),T.push(P.minFilter),T.push(P.anisotropy),T.push(P.internalFormat),T.push(P.format),T.push(P.type),T.push(P.generateMipmaps),T.push(P.premultiplyAlpha),T.push(P.flipY),T.push(P.unpackAlignment),T.push(P.colorSpace),T.join()}function $(P,T){const F=i.get(P);if(P.isVideoTexture&&Q(P),P.isRenderTargetTexture===!1&&P.version>0&&F.__version!==P.version){const J=P.image;if(J===null)console.warn("THREE.WebGLRenderer: Texture marked for update but no image data found.");else if(J.complete===!1)console.warn("THREE.WebGLRenderer: Texture marked for update but image is incomplete");else{ee(F,P,T);return}}t.bindTexture(n.TEXTURE_2D,F.__webglTexture,n.TEXTURE0+T)}function z(P,T){const F=i.get(P);if(P.version>0&&F.__version!==P.version){ee(F,P,T);return}t.bindTexture(n.TEXTURE_2D_ARRAY,F.__webglTexture,n.TEXTURE0+T)}function O(P,T){const F=i.get(P);if(P.version>0&&F.__version!==P.version){ee(F,P,T);return}t.bindTexture(n.TEXTURE_3D,F.__webglTexture,n.TEXTURE0+T)}function W(P,T){const F=i.get(P);if(P.version>0&&F.__version!==P.version){ue(F,P,T);return}t.bindTexture(n.TEXTURE_CUBE_MAP,F.__webglTexture,n.TEXTURE0+T)}const le={[gn]:n.REPEAT,[Ei]:n.CLAMP_TO_EDGE,[Vc]:n.MIRRORED_REPEAT},ae={[Hn]:n.NEAREST,[lb]:n.NEAREST_MIPMAP_NEAREST,[ur]:n.NEAREST_MIPMAP_LINEAR,[$n]:n.LINEAR,[Ba]:n.LINEAR_MIPMAP_NEAREST,[Yi]:n.LINEAR_MIPMAP_LINEAR},ge={[fb]:n.NEVER,[_b]:n.ALWAYS,[pb]:n.LESS,[Kf]:n.LEQUAL,[mb]:n.EQUAL,[yb]:n.GEQUAL,[gb]:n.GREATER,[vb]:n.NOTEQUAL};function Fe(P,T){if(T.type===ai&&e.has("OES_texture_float_linear")===!1&&(T.magFilter===$n||T.magFilter===Ba||T.magFilter===ur||T.magFilter===Yi||T.minFilter===$n||T.minFilter===Ba||T.minFilter===ur||T.minFilter===Yi)&&console.warn("THREE.WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(P,n.TEXTURE_WRAP_S,le[T.wrapS]),n.texParameteri(P,n.TEXTURE_WRAP_T,le[T.wrapT]),(P===n.TEXTURE_3D||P===n.TEXTURE_2D_ARRAY)&&n.texParameteri(P,n.TEXTURE_WRAP_R,le[T.wrapR]),n.texParameteri(P,n.TEXTURE_MAG_FILTER,ae[T.magFilter]),n.texParameteri(P,n.TEXTURE_MIN_FILTER,ae[T.minFilter]),T.compareFunction&&(n.texParameteri(P,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(P,n.TEXTURE_COMPARE_FUNC,ge[T.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(T.magFilter===Hn||T.minFilter!==ur&&T.minFilter!==Yi||T.type===ai&&e.has("OES_texture_float_linear")===!1)return;if(T.anisotropy>1||i.get(T).__currentAnisotropy){const F=e.get("EXT_texture_filter_anisotropic");n.texParameterf(P,F.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(T.anisotropy,s.getMaxAnisotropy())),i.get(T).__currentAnisotropy=T.anisotropy}}}function je(P,T){let F=!1;P.__webglInit===void 0&&(P.__webglInit=!0,T.addEventListener("dispose",x));const J=T.source;let te=h.get(J);te===void 0&&(te={},h.set(J,te));const j=V(T);if(j!==P.__cacheKey){te[j]===void 0&&(te[j]={texture:n.createTexture(),usedTimes:0},r.memory.textures++,F=!0),te[j].usedTimes++;const Re=te[P.__cacheKey];Re!==void 0&&(te[P.__cacheKey].usedTimes--,Re.usedTimes===0&&S(T)),P.__cacheKey=j,P.__webglTexture=te[j].texture}return F}function ee(P,T,F){let J=n.TEXTURE_2D;(T.isDataArrayTexture||T.isCompressedArrayTexture)&&(J=n.TEXTURE_2D_ARRAY),T.isData3DTexture&&(J=n.TEXTURE_3D);const te=je(P,T),j=T.source;t.bindTexture(J,P.__webglTexture,n.TEXTURE0+F);const Re=i.get(j);if(j.version!==Re.__version||te===!0){t.activeTexture(n.TEXTURE0+F);const me=pt.getPrimaries(pt.workingColorSpace),Ae=T.colorSpace===Ti?null:pt.getPrimaries(T.colorSpace),ct=T.colorSpace===Ti||me===Ae?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,T.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,T.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,T.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,ct);let fe=y(T.image,!1,s.maxTextureSize);fe=ye(T,fe);const Pe=o.convert(T.format,T.colorSpace),Ge=o.convert(T.type);let Ve=b(T.internalFormat,Pe,Ge,T.colorSpace,T.isVideoTexture);Fe(J,T);let Ce;const lt=T.mipmaps,qe=T.isVideoTexture!==!0,bt=Re.__version===void 0||te===!0,B=j.dataReady,Se=w(T,fe);if(T.isDepthTexture)Ve=v(T.format===Oo,T.type),bt&&(qe?t.texStorage2D(n.TEXTURE_2D,1,Ve,fe.width,fe.height):t.texImage2D(n.TEXTURE_2D,0,Ve,fe.width,fe.height,0,Pe,Ge,null));else if(T.isDataTexture)if(lt.length>0){qe&&bt&&t.texStorage2D(n.TEXTURE_2D,Se,Ve,lt[0].width,lt[0].height);for(let K=0,oe=lt.length;K<oe;K++)Ce=lt[K],qe?B&&t.texSubImage2D(n.TEXTURE_2D,K,0,0,Ce.width,Ce.height,Pe,Ge,Ce.data):t.texImage2D(n.TEXTURE_2D,K,Ve,Ce.width,Ce.height,0,Pe,Ge,Ce.data);T.generateMipmaps=!1}else qe?(bt&&t.texStorage2D(n.TEXTURE_2D,Se,Ve,fe.width,fe.height),B&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,fe.width,fe.height,Pe,Ge,fe.data)):t.texImage2D(n.TEXTURE_2D,0,Ve,fe.width,fe.height,0,Pe,Ge,fe.data);else if(T.isCompressedTexture)if(T.isCompressedArrayTexture){qe&&bt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Se,Ve,lt[0].width,lt[0].height,fe.depth);for(let K=0,oe=lt.length;K<oe;K++)if(Ce=lt[K],T.format!==Fn)if(Pe!==null)if(qe){if(B)if(T.layerUpdates.size>0){const Te=zh(Ce.width,Ce.height,T.format,T.type);for(const xe of T.layerUpdates){const Xe=Ce.data.subarray(xe*Te/Ce.data.BYTES_PER_ELEMENT,(xe+1)*Te/Ce.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,K,0,0,xe,Ce.width,Ce.height,1,Pe,Xe)}T.clearLayerUpdates()}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,K,0,0,0,Ce.width,Ce.height,fe.depth,Pe,Ce.data)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,K,Ve,Ce.width,Ce.height,fe.depth,0,Ce.data,0,0);else console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else qe?B&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,K,0,0,0,Ce.width,Ce.height,fe.depth,Pe,Ge,Ce.data):t.texImage3D(n.TEXTURE_2D_ARRAY,K,Ve,Ce.width,Ce.height,fe.depth,0,Pe,Ge,Ce.data)}else{qe&&bt&&t.texStorage2D(n.TEXTURE_2D,Se,Ve,lt[0].width,lt[0].height);for(let K=0,oe=lt.length;K<oe;K++)Ce=lt[K],T.format!==Fn?Pe!==null?qe?B&&t.compressedTexSubImage2D(n.TEXTURE_2D,K,0,0,Ce.width,Ce.height,Pe,Ce.data):t.compressedTexImage2D(n.TEXTURE_2D,K,Ve,Ce.width,Ce.height,0,Ce.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):qe?B&&t.texSubImage2D(n.TEXTURE_2D,K,0,0,Ce.width,Ce.height,Pe,Ge,Ce.data):t.texImage2D(n.TEXTURE_2D,K,Ve,Ce.width,Ce.height,0,Pe,Ge,Ce.data)}else if(T.isDataArrayTexture)if(qe){if(bt&&t.texStorage3D(n.TEXTURE_2D_ARRAY,Se,Ve,fe.width,fe.height,fe.depth),B)if(T.layerUpdates.size>0){const K=zh(fe.width,fe.height,T.format,T.type);for(const oe of T.layerUpdates){const Te=fe.data.subarray(oe*K/fe.data.BYTES_PER_ELEMENT,(oe+1)*K/fe.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,oe,fe.width,fe.height,1,Pe,Ge,Te)}T.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,fe.width,fe.height,fe.depth,Pe,Ge,fe.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,Ve,fe.width,fe.height,fe.depth,0,Pe,Ge,fe.data);else if(T.isData3DTexture)qe?(bt&&t.texStorage3D(n.TEXTURE_3D,Se,Ve,fe.width,fe.height,fe.depth),B&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,fe.width,fe.height,fe.depth,Pe,Ge,fe.data)):t.texImage3D(n.TEXTURE_3D,0,Ve,fe.width,fe.height,fe.depth,0,Pe,Ge,fe.data);else if(T.isFramebufferTexture){if(bt)if(qe)t.texStorage2D(n.TEXTURE_2D,Se,Ve,fe.width,fe.height);else{let K=fe.width,oe=fe.height;for(let Te=0;Te<Se;Te++)t.texImage2D(n.TEXTURE_2D,Te,Ve,K,oe,0,Pe,Ge,null),K>>=1,oe>>=1}}else if(lt.length>0){if(qe&&bt){const K=ne(lt[0]);t.texStorage2D(n.TEXTURE_2D,Se,Ve,K.width,K.height)}for(let K=0,oe=lt.length;K<oe;K++)Ce=lt[K],qe?B&&t.texSubImage2D(n.TEXTURE_2D,K,0,0,Pe,Ge,Ce):t.texImage2D(n.TEXTURE_2D,K,Ve,Pe,Ge,Ce);T.generateMipmaps=!1}else if(qe){if(bt){const K=ne(fe);t.texStorage2D(n.TEXTURE_2D,Se,Ve,K.width,K.height)}B&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,Pe,Ge,fe)}else t.texImage2D(n.TEXTURE_2D,0,Ve,Pe,Ge,fe);g(T)&&m(J),Re.__version=j.version,T.onUpdate&&T.onUpdate(T)}P.__version=T.version}function ue(P,T,F){if(T.image.length!==6)return;const J=je(P,T),te=T.source;t.bindTexture(n.TEXTURE_CUBE_MAP,P.__webglTexture,n.TEXTURE0+F);const j=i.get(te);if(te.version!==j.__version||J===!0){t.activeTexture(n.TEXTURE0+F);const Re=pt.getPrimaries(pt.workingColorSpace),me=T.colorSpace===Ti?null:pt.getPrimaries(T.colorSpace),Ae=T.colorSpace===Ti||Re===me?n.NONE:n.BROWSER_DEFAULT_WEBGL;n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,T.flipY),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,T.premultiplyAlpha),n.pixelStorei(n.UNPACK_ALIGNMENT,T.unpackAlignment),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ae);const ct=T.isCompressedTexture||T.image[0].isCompressedTexture,fe=T.image[0]&&T.image[0].isDataTexture,Pe=[];for(let oe=0;oe<6;oe++)!ct&&!fe?Pe[oe]=y(T.image[oe],!0,s.maxCubemapSize):Pe[oe]=fe?T.image[oe].image:T.image[oe],Pe[oe]=ye(T,Pe[oe]);const Ge=Pe[0],Ve=o.convert(T.format,T.colorSpace),Ce=o.convert(T.type),lt=b(T.internalFormat,Ve,Ce,T.colorSpace),qe=T.isVideoTexture!==!0,bt=j.__version===void 0||J===!0,B=te.dataReady;let Se=w(T,Ge);Fe(n.TEXTURE_CUBE_MAP,T);let K;if(ct){qe&&bt&&t.texStorage2D(n.TEXTURE_CUBE_MAP,Se,lt,Ge.width,Ge.height);for(let oe=0;oe<6;oe++){K=Pe[oe].mipmaps;for(let Te=0;Te<K.length;Te++){const xe=K[Te];T.format!==Fn?Ve!==null?qe?B&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te,0,0,xe.width,xe.height,Ve,xe.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te,lt,xe.width,xe.height,0,xe.data):console.warn("THREE.WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):qe?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te,0,0,xe.width,xe.height,Ve,Ce,xe.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te,lt,xe.width,xe.height,0,Ve,Ce,xe.data)}}}else{if(K=T.mipmaps,qe&&bt){K.length>0&&Se++;const oe=ne(Pe[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,Se,lt,oe.width,oe.height)}for(let oe=0;oe<6;oe++)if(fe){qe?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,0,0,0,Pe[oe].width,Pe[oe].height,Ve,Ce,Pe[oe].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,0,lt,Pe[oe].width,Pe[oe].height,0,Ve,Ce,Pe[oe].data);for(let Te=0;Te<K.length;Te++){const Xe=K[Te].image[oe].image;qe?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te+1,0,0,Xe.width,Xe.height,Ve,Ce,Xe.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te+1,lt,Xe.width,Xe.height,0,Ve,Ce,Xe.data)}}else{qe?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,0,0,0,Ve,Ce,Pe[oe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,0,lt,Ve,Ce,Pe[oe]);for(let Te=0;Te<K.length;Te++){const xe=K[Te];qe?B&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te+1,0,0,Ve,Ce,xe.image[oe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+oe,Te+1,lt,Ve,Ce,xe.image[oe])}}}g(T)&&m(n.TEXTURE_CUBE_MAP),j.__version=te.version,T.onUpdate&&T.onUpdate(T)}P.__version=T.version}function Ee(P,T,F,J,te,j){const Re=o.convert(F.format,F.colorSpace),me=o.convert(F.type),Ae=b(F.internalFormat,Re,me,F.colorSpace),ct=i.get(T),fe=i.get(F);if(fe.__renderTarget=T,!ct.__hasExternalTextures){const Pe=Math.max(1,T.width>>j),Ge=Math.max(1,T.height>>j);te===n.TEXTURE_3D||te===n.TEXTURE_2D_ARRAY?t.texImage3D(te,j,Ae,Pe,Ge,T.depth,0,Re,me,null):t.texImage2D(te,j,Ae,Pe,Ge,0,Re,me,null)}t.bindFramebuffer(n.FRAMEBUFFER,P),re(T)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,J,te,fe.__webglTexture,0,se(T)):(te===n.TEXTURE_2D||te>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&te<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,J,te,fe.__webglTexture,j),t.bindFramebuffer(n.FRAMEBUFFER,null)}function ve(P,T,F){if(n.bindRenderbuffer(n.RENDERBUFFER,P),T.depthBuffer){const J=T.depthTexture,te=J&&J.isDepthTexture?J.type:null,j=v(T.stencilBuffer,te),Re=T.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,me=se(T);re(T)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,me,j,T.width,T.height):F?n.renderbufferStorageMultisample(n.RENDERBUFFER,me,j,T.width,T.height):n.renderbufferStorage(n.RENDERBUFFER,j,T.width,T.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,Re,n.RENDERBUFFER,P)}else{const J=T.textures;for(let te=0;te<J.length;te++){const j=J[te],Re=o.convert(j.format,j.colorSpace),me=o.convert(j.type),Ae=b(j.internalFormat,Re,me,j.colorSpace),ct=se(T);F&&re(T)===!1?n.renderbufferStorageMultisample(n.RENDERBUFFER,ct,Ae,T.width,T.height):re(T)?a.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ct,Ae,T.width,T.height):n.renderbufferStorage(n.RENDERBUFFER,Ae,T.width,T.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function Ie(P,T){if(T&&T.isWebGLCubeRenderTarget)throw new Error("Depth Texture with cube render targets is not supported");if(t.bindFramebuffer(n.FRAMEBUFFER,P),!(T.depthTexture&&T.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");const J=i.get(T.depthTexture);J.__renderTarget=T,(!J.__webglTexture||T.depthTexture.image.width!==T.width||T.depthTexture.image.height!==T.height)&&(T.depthTexture.image.width=T.width,T.depthTexture.image.height=T.height,T.depthTexture.needsUpdate=!0),$(T.depthTexture,0);const te=J.__webglTexture,j=se(T);if(T.depthTexture.format===Bo)re(T)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,te,0,j):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,te,0);else if(T.depthTexture.format===Oo)re(T)?a.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,te,0,j):n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_STENCIL_ATTACHMENT,n.TEXTURE_2D,te,0);else throw new Error("Unknown depthTexture format")}function nt(P){const T=i.get(P),F=P.isWebGLCubeRenderTarget===!0;if(T.__boundDepthTexture!==P.depthTexture){const J=P.depthTexture;if(T.__depthDisposeCallback&&T.__depthDisposeCallback(),J){const te=()=>{delete T.__boundDepthTexture,delete T.__depthDisposeCallback,J.removeEventListener("dispose",te)};J.addEventListener("dispose",te),T.__depthDisposeCallback=te}T.__boundDepthTexture=J}if(P.depthTexture&&!T.__autoAllocateDepthBuffer){if(F)throw new Error("target.depthTexture not supported in Cube render targets");Ie(T.__webglFramebuffer,P)}else if(F){T.__webglDepthbuffer=[];for(let J=0;J<6;J++)if(t.bindFramebuffer(n.FRAMEBUFFER,T.__webglFramebuffer[J]),T.__webglDepthbuffer[J]===void 0)T.__webglDepthbuffer[J]=n.createRenderbuffer(),ve(T.__webglDepthbuffer[J],P,!1);else{const te=P.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,j=T.__webglDepthbuffer[J];n.bindRenderbuffer(n.RENDERBUFFER,j),n.framebufferRenderbuffer(n.FRAMEBUFFER,te,n.RENDERBUFFER,j)}}else if(t.bindFramebuffer(n.FRAMEBUFFER,T.__webglFramebuffer),T.__webglDepthbuffer===void 0)T.__webglDepthbuffer=n.createRenderbuffer(),ve(T.__webglDepthbuffer,P,!1);else{const J=P.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,te=T.__webglDepthbuffer;n.bindRenderbuffer(n.RENDERBUFFER,te),n.framebufferRenderbuffer(n.FRAMEBUFFER,J,n.RENDERBUFFER,te)}t.bindFramebuffer(n.FRAMEBUFFER,null)}function He(P,T,F){const J=i.get(P);T!==void 0&&Ee(J.__webglFramebuffer,P,P.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),F!==void 0&&nt(P)}function rt(P){const T=P.texture,F=i.get(P),J=i.get(T);P.addEventListener("dispose",E);const te=P.textures,j=P.isWebGLCubeRenderTarget===!0,Re=te.length>1;if(Re||(J.__webglTexture===void 0&&(J.__webglTexture=n.createTexture()),J.__version=T.version,r.memory.textures++),j){F.__webglFramebuffer=[];for(let me=0;me<6;me++)if(T.mipmaps&&T.mipmaps.length>0){F.__webglFramebuffer[me]=[];for(let Ae=0;Ae<T.mipmaps.length;Ae++)F.__webglFramebuffer[me][Ae]=n.createFramebuffer()}else F.__webglFramebuffer[me]=n.createFramebuffer()}else{if(T.mipmaps&&T.mipmaps.length>0){F.__webglFramebuffer=[];for(let me=0;me<T.mipmaps.length;me++)F.__webglFramebuffer[me]=n.createFramebuffer()}else F.__webglFramebuffer=n.createFramebuffer();if(Re)for(let me=0,Ae=te.length;me<Ae;me++){const ct=i.get(te[me]);ct.__webglTexture===void 0&&(ct.__webglTexture=n.createTexture(),r.memory.textures++)}if(P.samples>0&&re(P)===!1){F.__webglMultisampledFramebuffer=n.createFramebuffer(),F.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,F.__webglMultisampledFramebuffer);for(let me=0;me<te.length;me++){const Ae=te[me];F.__webglColorRenderbuffer[me]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,F.__webglColorRenderbuffer[me]);const ct=o.convert(Ae.format,Ae.colorSpace),fe=o.convert(Ae.type),Pe=b(Ae.internalFormat,ct,fe,Ae.colorSpace,P.isXRRenderTarget===!0),Ge=se(P);n.renderbufferStorageMultisample(n.RENDERBUFFER,Ge,Pe,P.width,P.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+me,n.RENDERBUFFER,F.__webglColorRenderbuffer[me])}n.bindRenderbuffer(n.RENDERBUFFER,null),P.depthBuffer&&(F.__webglDepthRenderbuffer=n.createRenderbuffer(),ve(F.__webglDepthRenderbuffer,P,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(j){t.bindTexture(n.TEXTURE_CUBE_MAP,J.__webglTexture),Fe(n.TEXTURE_CUBE_MAP,T);for(let me=0;me<6;me++)if(T.mipmaps&&T.mipmaps.length>0)for(let Ae=0;Ae<T.mipmaps.length;Ae++)Ee(F.__webglFramebuffer[me][Ae],P,T,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+me,Ae);else Ee(F.__webglFramebuffer[me],P,T,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+me,0);g(T)&&m(n.TEXTURE_CUBE_MAP),t.unbindTexture()}else if(Re){for(let me=0,Ae=te.length;me<Ae;me++){const ct=te[me],fe=i.get(ct);t.bindTexture(n.TEXTURE_2D,fe.__webglTexture),Fe(n.TEXTURE_2D,ct),Ee(F.__webglFramebuffer,P,ct,n.COLOR_ATTACHMENT0+me,n.TEXTURE_2D,0),g(ct)&&m(n.TEXTURE_2D)}t.unbindTexture()}else{let me=n.TEXTURE_2D;if((P.isWebGL3DRenderTarget||P.isWebGLArrayRenderTarget)&&(me=P.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(me,J.__webglTexture),Fe(me,T),T.mipmaps&&T.mipmaps.length>0)for(let Ae=0;Ae<T.mipmaps.length;Ae++)Ee(F.__webglFramebuffer[Ae],P,T,n.COLOR_ATTACHMENT0,me,Ae);else Ee(F.__webglFramebuffer,P,T,n.COLOR_ATTACHMENT0,me,0);g(T)&&m(me),t.unbindTexture()}P.depthBuffer&&nt(P)}function mt(P){const T=P.textures;for(let F=0,J=T.length;F<J;F++){const te=T[F];if(g(te)){const j=_(P),Re=i.get(te).__webglTexture;t.bindTexture(j,Re),m(j),t.unbindTexture()}}}const at=[],D=[];function Tt(P){if(P.samples>0){if(re(P)===!1){const T=P.textures,F=P.width,J=P.height;let te=n.COLOR_BUFFER_BIT;const j=P.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Re=i.get(P),me=T.length>1;if(me)for(let Ae=0;Ae<T.length;Ae++)t.bindFramebuffer(n.FRAMEBUFFER,Re.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ae,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Re.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ae,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Re.__webglMultisampledFramebuffer),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Re.__webglFramebuffer);for(let Ae=0;Ae<T.length;Ae++){if(P.resolveDepthBuffer&&(P.depthBuffer&&(te|=n.DEPTH_BUFFER_BIT),P.stencilBuffer&&P.resolveStencilBuffer&&(te|=n.STENCIL_BUFFER_BIT)),me){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Re.__webglColorRenderbuffer[Ae]);const ct=i.get(T[Ae]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,ct,0)}n.blitFramebuffer(0,0,F,J,0,0,F,J,te,n.NEAREST),c===!0&&(at.length=0,D.length=0,at.push(n.COLOR_ATTACHMENT0+Ae),P.depthBuffer&&P.resolveDepthBuffer===!1&&(at.push(j),D.push(j),n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,D)),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,at))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),me)for(let Ae=0;Ae<T.length;Ae++){t.bindFramebuffer(n.FRAMEBUFFER,Re.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ae,n.RENDERBUFFER,Re.__webglColorRenderbuffer[Ae]);const ct=i.get(T[Ae]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Re.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+Ae,n.TEXTURE_2D,ct,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Re.__webglMultisampledFramebuffer)}else if(P.depthBuffer&&P.resolveDepthBuffer===!1&&c){const T=P.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[T])}}}function se(P){return Math.min(s.maxSamples,P.samples)}function re(P){const T=i.get(P);return P.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&T.__useRenderToTexture!==!1}function Q(P){const T=r.render.frame;u.get(P)!==T&&(u.set(P,T),P.update())}function ye(P,T){const F=P.colorSpace,J=P.format,te=P.type;return P.isCompressedTexture===!0||P.isVideoTexture===!0||F!==Xs&&F!==Ti&&(pt.getTransfer(F)===xt?(J!==Fn||te!==di)&&console.warn("THREE.WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):console.error("THREE.WebGLTextures: Unsupported texture color space:",F)),T}function ne(P){return typeof HTMLImageElement<"u"&&P instanceof HTMLImageElement?(l.width=P.naturalWidth||P.width,l.height=P.naturalHeight||P.height):typeof VideoFrame<"u"&&P instanceof VideoFrame?(l.width=P.displayWidth,l.height=P.displayHeight):(l.width=P.width,l.height=P.height),l}this.allocateTextureUnit=k,this.resetTextureUnits=N,this.setTexture2D=$,this.setTexture2DArray=z,this.setTexture3D=O,this.setTextureCube=W,this.rebindTextures=He,this.setupRenderTarget=rt,this.updateRenderTargetMipmap=mt,this.updateMultisampleRenderTarget=Tt,this.setupDepthRenderbuffer=nt,this.setupFrameBufferTexture=Ee,this.useMultisampledRTT=re}function Iw(n,e){function t(i,s=Ti){let o;const r=pt.getTransfer(s);if(i===di)return n.UNSIGNED_BYTE;if(i===Gl)return n.UNSIGNED_SHORT_4_4_4_4;if(i===Vl)return n.UNSIGNED_SHORT_5_5_5_1;if(i===Vf)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===Hf)return n.BYTE;if(i===Gf)return n.SHORT;if(i===No)return n.UNSIGNED_SHORT;if(i===Hl)return n.INT;if(i===ts)return n.UNSIGNED_INT;if(i===ai)return n.FLOAT;if(i===$o)return n.HALF_FLOAT;if(i===Wf)return n.ALPHA;if(i===$f)return n.RGB;if(i===Fn)return n.RGBA;if(i===Zf)return n.LUMINANCE;if(i===Xf)return n.LUMINANCE_ALPHA;if(i===Bo)return n.DEPTH_COMPONENT;if(i===Oo)return n.DEPTH_STENCIL;if(i===qf)return n.RED;if(i===Wl)return n.RED_INTEGER;if(i===jf)return n.RG;if(i===$l)return n.RG_INTEGER;if(i===Zl)return n.RGBA_INTEGER;if(i===qr||i===jr||i===Yr||i===Jr)if(r===xt)if(o=e.get("WEBGL_compressed_texture_s3tc_srgb"),o!==null){if(i===qr)return o.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===jr)return o.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===Yr)return o.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===Jr)return o.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(o=e.get("WEBGL_compressed_texture_s3tc"),o!==null){if(i===qr)return o.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===jr)return o.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===Yr)return o.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===Jr)return o.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===Wc||i===$c||i===Zc||i===Xc)if(o=e.get("WEBGL_compressed_texture_pvrtc"),o!==null){if(i===Wc)return o.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===$c)return o.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===Zc)return o.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===Xc)return o.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===qc||i===jc||i===Yc)if(o=e.get("WEBGL_compressed_texture_etc"),o!==null){if(i===qc||i===jc)return r===xt?o.COMPRESSED_SRGB8_ETC2:o.COMPRESSED_RGB8_ETC2;if(i===Yc)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:o.COMPRESSED_RGBA8_ETC2_EAC}else return null;if(i===Jc||i===Kc||i===Qc||i===el||i===tl||i===nl||i===il||i===sl||i===ol||i===rl||i===al||i===cl||i===ll||i===ul)if(o=e.get("WEBGL_compressed_texture_astc"),o!==null){if(i===Jc)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:o.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===Kc)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:o.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===Qc)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:o.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===el)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:o.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===tl)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:o.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===nl)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:o.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===il)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:o.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===sl)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:o.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===ol)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:o.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===rl)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:o.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===al)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:o.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===cl)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:o.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===ll)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:o.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===ul)return r===xt?o.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:o.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===Kr||i===hl||i===dl)if(o=e.get("EXT_texture_compression_bptc"),o!==null){if(i===Kr)return r===xt?o.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:o.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===hl)return o.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===dl)return o.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===Yf||i===fl||i===pl||i===ml)if(o=e.get("EXT_texture_compression_rgtc"),o!==null){if(i===Kr)return o.COMPRESSED_RED_RGTC1_EXT;if(i===fl)return o.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===pl)return o.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===ml)return o.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===Uo?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:t}}const Dw=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,kw=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class Nw{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t,i){if(this.texture===null){const s=new dn,o=e.properties.get(s);o.__webglTexture=t.texture,(t.depthNear!==i.depthNear||t.depthFar!==i.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=s}}getMesh(e){if(this.texture!==null&&this.mesh===null){const t=e.cameras[0].viewport,i=new fi({vertexShader:Dw,fragmentShader:kw,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new U(new hn(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class Uw extends Ks{constructor(e,t){super();const i=this;let s=null,o=1,r=null,a="local-floor",c=1,l=null,u=null,d=null,h=null,f=null,p=null;const y=new Nw,g=t.getContextAttributes();let m=null,_=null;const b=[],v=[],w=new he;let x=null;const E=new Pn;E.viewport=new Ot;const A=new Pn;A.viewport=new Ot;const S=[E,A],M=new nS;let R=null,N=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(ee){let ue=b[ee];return ue===void 0&&(ue=new ic,b[ee]=ue),ue.getTargetRaySpace()},this.getControllerGrip=function(ee){let ue=b[ee];return ue===void 0&&(ue=new ic,b[ee]=ue),ue.getGripSpace()},this.getHand=function(ee){let ue=b[ee];return ue===void 0&&(ue=new ic,b[ee]=ue),ue.getHandSpace()};function k(ee){const ue=v.indexOf(ee.inputSource);if(ue===-1)return;const Ee=b[ue];Ee!==void 0&&(Ee.update(ee.inputSource,ee.frame,l||r),Ee.dispatchEvent({type:ee.type,data:ee.inputSource}))}function V(){s.removeEventListener("select",k),s.removeEventListener("selectstart",k),s.removeEventListener("selectend",k),s.removeEventListener("squeeze",k),s.removeEventListener("squeezestart",k),s.removeEventListener("squeezeend",k),s.removeEventListener("end",V),s.removeEventListener("inputsourceschange",$);for(let ee=0;ee<b.length;ee++){const ue=v[ee];ue!==null&&(v[ee]=null,b[ee].disconnect(ue))}R=null,N=null,y.reset(),e.setRenderTarget(m),f=null,h=null,d=null,s=null,_=null,je.stop(),i.isPresenting=!1,e.setPixelRatio(x),e.setSize(w.width,w.height,!1),i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(ee){o=ee,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(ee){a=ee,i.isPresenting===!0&&console.warn("THREE.WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return l||r},this.setReferenceSpace=function(ee){l=ee},this.getBaseLayer=function(){return h!==null?h:f},this.getBinding=function(){return d},this.getFrame=function(){return p},this.getSession=function(){return s},this.setSession=async function(ee){if(s=ee,s!==null){if(m=e.getRenderTarget(),s.addEventListener("select",k),s.addEventListener("selectstart",k),s.addEventListener("selectend",k),s.addEventListener("squeeze",k),s.addEventListener("squeezestart",k),s.addEventListener("squeezeend",k),s.addEventListener("end",V),s.addEventListener("inputsourceschange",$),g.xrCompatible!==!0&&await t.makeXRCompatible(),x=e.getPixelRatio(),e.getSize(w),typeof XRWebGLBinding<"u"&&"createProjectionLayer"in XRWebGLBinding.prototype){let Ee=null,ve=null,Ie=null;g.depth&&(Ie=g.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,Ee=g.stencil?Oo:Bo,ve=g.stencil?Uo:ts);const nt={colorFormat:t.RGBA8,depthFormat:Ie,scaleFactor:o};d=new XRWebGLBinding(s,t),h=d.createProjectionLayer(nt),s.updateRenderState({layers:[h]}),e.setPixelRatio(1),e.setSize(h.textureWidth,h.textureHeight,!1),_=new ns(h.textureWidth,h.textureHeight,{format:Fn,type:di,depthTexture:new up(h.textureWidth,h.textureHeight,ve,void 0,void 0,void 0,void 0,void 0,void 0,Ee),stencilBuffer:g.stencil,colorSpace:e.outputColorSpace,samples:g.antialias?4:0,resolveDepthBuffer:h.ignoreDepthValues===!1,resolveStencilBuffer:h.ignoreDepthValues===!1})}else{const Ee={antialias:g.antialias,alpha:!0,depth:g.depth,stencil:g.stencil,framebufferScaleFactor:o};f=new XRWebGLLayer(s,t,Ee),s.updateRenderState({baseLayer:f}),e.setPixelRatio(1),e.setSize(f.framebufferWidth,f.framebufferHeight,!1),_=new ns(f.framebufferWidth,f.framebufferHeight,{format:Fn,type:di,colorSpace:e.outputColorSpace,stencilBuffer:g.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1})}_.isXRRenderTarget=!0,this.setFoveation(c),l=null,r=await s.requestReferenceSpace(a),je.setContext(s),je.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return y.getDepthTexture()};function $(ee){for(let ue=0;ue<ee.removed.length;ue++){const Ee=ee.removed[ue],ve=v.indexOf(Ee);ve>=0&&(v[ve]=null,b[ve].disconnect(Ee))}for(let ue=0;ue<ee.added.length;ue++){const Ee=ee.added[ue];let ve=v.indexOf(Ee);if(ve===-1){for(let nt=0;nt<b.length;nt++)if(nt>=v.length){v.push(Ee),ve=nt;break}else if(v[nt]===null){v[nt]=Ee,ve=nt;break}if(ve===-1)break}const Ie=b[ve];Ie&&Ie.connect(Ee)}}const z=new L,O=new L;function W(ee,ue,Ee){z.setFromMatrixPosition(ue.matrixWorld),O.setFromMatrixPosition(Ee.matrixWorld);const ve=z.distanceTo(O),Ie=ue.projectionMatrix.elements,nt=Ee.projectionMatrix.elements,He=Ie[14]/(Ie[10]-1),rt=Ie[14]/(Ie[10]+1),mt=(Ie[9]+1)/Ie[5],at=(Ie[9]-1)/Ie[5],D=(Ie[8]-1)/Ie[0],Tt=(nt[8]+1)/nt[0],se=He*D,re=He*Tt,Q=ve/(-D+Tt),ye=Q*-D;if(ue.matrixWorld.decompose(ee.position,ee.quaternion,ee.scale),ee.translateX(ye),ee.translateZ(Q),ee.matrixWorld.compose(ee.position,ee.quaternion,ee.scale),ee.matrixWorldInverse.copy(ee.matrixWorld).invert(),Ie[10]===-1)ee.projectionMatrix.copy(ue.projectionMatrix),ee.projectionMatrixInverse.copy(ue.projectionMatrixInverse);else{const ne=He+Q,P=rt+Q,T=se-ye,F=re+(ve-ye),J=mt*rt/P*ne,te=at*rt/P*ne;ee.projectionMatrix.makePerspective(T,F,J,te,ne,P),ee.projectionMatrixInverse.copy(ee.projectionMatrix).invert()}}function le(ee,ue){ue===null?ee.matrixWorld.copy(ee.matrix):ee.matrixWorld.multiplyMatrices(ue.matrixWorld,ee.matrix),ee.matrixWorldInverse.copy(ee.matrixWorld).invert()}this.updateCamera=function(ee){if(s===null)return;let ue=ee.near,Ee=ee.far;y.texture!==null&&(y.depthNear>0&&(ue=y.depthNear),y.depthFar>0&&(Ee=y.depthFar)),M.near=A.near=E.near=ue,M.far=A.far=E.far=Ee,(R!==M.near||N!==M.far)&&(s.updateRenderState({depthNear:M.near,depthFar:M.far}),R=M.near,N=M.far),E.layers.mask=ee.layers.mask|2,A.layers.mask=ee.layers.mask|4,M.layers.mask=E.layers.mask|A.layers.mask;const ve=ee.parent,Ie=M.cameras;le(M,ve);for(let nt=0;nt<Ie.length;nt++)le(Ie[nt],ve);Ie.length===2?W(M,E,A):M.projectionMatrix.copy(E.projectionMatrix),ae(ee,M,ve)};function ae(ee,ue,Ee){Ee===null?ee.matrix.copy(ue.matrixWorld):(ee.matrix.copy(Ee.matrixWorld),ee.matrix.invert(),ee.matrix.multiply(ue.matrixWorld)),ee.matrix.decompose(ee.position,ee.quaternion,ee.scale),ee.updateMatrixWorld(!0),ee.projectionMatrix.copy(ue.projectionMatrix),ee.projectionMatrixInverse.copy(ue.projectionMatrixInverse),ee.isPerspectiveCamera&&(ee.fov=zo*2*Math.atan(1/ee.projectionMatrix.elements[5]),ee.zoom=1)}this.getCamera=function(){return M},this.getFoveation=function(){if(!(h===null&&f===null))return c},this.setFoveation=function(ee){c=ee,h!==null&&(h.fixedFoveation=ee),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=ee)},this.hasDepthSensing=function(){return y.texture!==null},this.getDepthSensingMesh=function(){return y.getMesh(M)};let ge=null;function Fe(ee,ue){if(u=ue.getViewerPose(l||r),p=ue,u!==null){const Ee=u.views;f!==null&&(e.setRenderTargetFramebuffer(_,f.framebuffer),e.setRenderTarget(_));let ve=!1;Ee.length!==M.cameras.length&&(M.cameras.length=0,ve=!0);for(let He=0;He<Ee.length;He++){const rt=Ee[He];let mt=null;if(f!==null)mt=f.getViewport(rt);else{const D=d.getViewSubImage(h,rt);mt=D.viewport,He===0&&(e.setRenderTargetTextures(_,D.colorTexture,D.depthStencilTexture),e.setRenderTarget(_))}let at=S[He];at===void 0&&(at=new Pn,at.layers.enable(He),at.viewport=new Ot,S[He]=at),at.matrix.fromArray(rt.transform.matrix),at.matrix.decompose(at.position,at.quaternion,at.scale),at.projectionMatrix.fromArray(rt.projectionMatrix),at.projectionMatrixInverse.copy(at.projectionMatrix).invert(),at.viewport.set(mt.x,mt.y,mt.width,mt.height),He===0&&(M.matrix.copy(at.matrix),M.matrix.decompose(M.position,M.quaternion,M.scale)),ve===!0&&M.cameras.push(at)}const Ie=s.enabledFeatures;if(Ie&&Ie.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&d){const He=d.getDepthInformation(Ee[0]);He&&He.isValid&&He.texture&&y.init(e,He,s.renderState)}}for(let Ee=0;Ee<b.length;Ee++){const ve=v[Ee],Ie=b[Ee];ve!==null&&Ie!==void 0&&Ie.update(ve,ue,l||r)}ge&&ge(ee,ue),ue.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ue}),p=null}const je=new Sp;je.setAnimationLoop(Fe),this.setAnimationLoop=function(ee){ge=ee},this.dispose=function(){}}}const Wi=new Yn,Bw=new Mt;function Ow(n,e){function t(g,m){g.matrixAutoUpdate===!0&&g.updateMatrix(),m.value.copy(g.matrix)}function i(g,m){m.color.getRGB(g.fogColor.value,sp(n)),m.isFog?(g.fogNear.value=m.near,g.fogFar.value=m.far):m.isFogExp2&&(g.fogDensity.value=m.density)}function s(g,m,_,b,v){m.isMeshBasicMaterial||m.isMeshLambertMaterial?o(g,m):m.isMeshToonMaterial?(o(g,m),d(g,m)):m.isMeshPhongMaterial?(o(g,m),u(g,m)):m.isMeshStandardMaterial?(o(g,m),h(g,m),m.isMeshPhysicalMaterial&&f(g,m,v)):m.isMeshMatcapMaterial?(o(g,m),p(g,m)):m.isMeshDepthMaterial?o(g,m):m.isMeshDistanceMaterial?(o(g,m),y(g,m)):m.isMeshNormalMaterial?o(g,m):m.isLineBasicMaterial?(r(g,m),m.isLineDashedMaterial&&a(g,m)):m.isPointsMaterial?c(g,m,_,b):m.isSpriteMaterial?l(g,m):m.isShadowMaterial?(g.color.value.copy(m.color),g.opacity.value=m.opacity):m.isShaderMaterial&&(m.uniformsNeedUpdate=!1)}function o(g,m){g.opacity.value=m.opacity,m.color&&g.diffuse.value.copy(m.color),m.emissive&&g.emissive.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity),m.map&&(g.map.value=m.map,t(m.map,g.mapTransform)),m.alphaMap&&(g.alphaMap.value=m.alphaMap,t(m.alphaMap,g.alphaMapTransform)),m.bumpMap&&(g.bumpMap.value=m.bumpMap,t(m.bumpMap,g.bumpMapTransform),g.bumpScale.value=m.bumpScale,m.side===on&&(g.bumpScale.value*=-1)),m.normalMap&&(g.normalMap.value=m.normalMap,t(m.normalMap,g.normalMapTransform),g.normalScale.value.copy(m.normalScale),m.side===on&&g.normalScale.value.negate()),m.displacementMap&&(g.displacementMap.value=m.displacementMap,t(m.displacementMap,g.displacementMapTransform),g.displacementScale.value=m.displacementScale,g.displacementBias.value=m.displacementBias),m.emissiveMap&&(g.emissiveMap.value=m.emissiveMap,t(m.emissiveMap,g.emissiveMapTransform)),m.specularMap&&(g.specularMap.value=m.specularMap,t(m.specularMap,g.specularMapTransform)),m.alphaTest>0&&(g.alphaTest.value=m.alphaTest);const _=e.get(m),b=_.envMap,v=_.envMapRotation;b&&(g.envMap.value=b,Wi.copy(v),Wi.x*=-1,Wi.y*=-1,Wi.z*=-1,b.isCubeTexture&&b.isRenderTargetTexture===!1&&(Wi.y*=-1,Wi.z*=-1),g.envMapRotation.value.setFromMatrix4(Bw.makeRotationFromEuler(Wi)),g.flipEnvMap.value=b.isCubeTexture&&b.isRenderTargetTexture===!1?-1:1,g.reflectivity.value=m.reflectivity,g.ior.value=m.ior,g.refractionRatio.value=m.refractionRatio),m.lightMap&&(g.lightMap.value=m.lightMap,g.lightMapIntensity.value=m.lightMapIntensity,t(m.lightMap,g.lightMapTransform)),m.aoMap&&(g.aoMap.value=m.aoMap,g.aoMapIntensity.value=m.aoMapIntensity,t(m.aoMap,g.aoMapTransform))}function r(g,m){g.diffuse.value.copy(m.color),g.opacity.value=m.opacity,m.map&&(g.map.value=m.map,t(m.map,g.mapTransform))}function a(g,m){g.dashSize.value=m.dashSize,g.totalSize.value=m.dashSize+m.gapSize,g.scale.value=m.scale}function c(g,m,_,b){g.diffuse.value.copy(m.color),g.opacity.value=m.opacity,g.size.value=m.size*_,g.scale.value=b*.5,m.map&&(g.map.value=m.map,t(m.map,g.uvTransform)),m.alphaMap&&(g.alphaMap.value=m.alphaMap,t(m.alphaMap,g.alphaMapTransform)),m.alphaTest>0&&(g.alphaTest.value=m.alphaTest)}function l(g,m){g.diffuse.value.copy(m.color),g.opacity.value=m.opacity,g.rotation.value=m.rotation,m.map&&(g.map.value=m.map,t(m.map,g.mapTransform)),m.alphaMap&&(g.alphaMap.value=m.alphaMap,t(m.alphaMap,g.alphaMapTransform)),m.alphaTest>0&&(g.alphaTest.value=m.alphaTest)}function u(g,m){g.specular.value.copy(m.specular),g.shininess.value=Math.max(m.shininess,1e-4)}function d(g,m){m.gradientMap&&(g.gradientMap.value=m.gradientMap)}function h(g,m){g.metalness.value=m.metalness,m.metalnessMap&&(g.metalnessMap.value=m.metalnessMap,t(m.metalnessMap,g.metalnessMapTransform)),g.roughness.value=m.roughness,m.roughnessMap&&(g.roughnessMap.value=m.roughnessMap,t(m.roughnessMap,g.roughnessMapTransform)),m.envMap&&(g.envMapIntensity.value=m.envMapIntensity)}function f(g,m,_){g.ior.value=m.ior,m.sheen>0&&(g.sheenColor.value.copy(m.sheenColor).multiplyScalar(m.sheen),g.sheenRoughness.value=m.sheenRoughness,m.sheenColorMap&&(g.sheenColorMap.value=m.sheenColorMap,t(m.sheenColorMap,g.sheenColorMapTransform)),m.sheenRoughnessMap&&(g.sheenRoughnessMap.value=m.sheenRoughnessMap,t(m.sheenRoughnessMap,g.sheenRoughnessMapTransform))),m.clearcoat>0&&(g.clearcoat.value=m.clearcoat,g.clearcoatRoughness.value=m.clearcoatRoughness,m.clearcoatMap&&(g.clearcoatMap.value=m.clearcoatMap,t(m.clearcoatMap,g.clearcoatMapTransform)),m.clearcoatRoughnessMap&&(g.clearcoatRoughnessMap.value=m.clearcoatRoughnessMap,t(m.clearcoatRoughnessMap,g.clearcoatRoughnessMapTransform)),m.clearcoatNormalMap&&(g.clearcoatNormalMap.value=m.clearcoatNormalMap,t(m.clearcoatNormalMap,g.clearcoatNormalMapTransform),g.clearcoatNormalScale.value.copy(m.clearcoatNormalScale),m.side===on&&g.clearcoatNormalScale.value.negate())),m.dispersion>0&&(g.dispersion.value=m.dispersion),m.iridescence>0&&(g.iridescence.value=m.iridescence,g.iridescenceIOR.value=m.iridescenceIOR,g.iridescenceThicknessMinimum.value=m.iridescenceThicknessRange[0],g.iridescenceThicknessMaximum.value=m.iridescenceThicknessRange[1],m.iridescenceMap&&(g.iridescenceMap.value=m.iridescenceMap,t(m.iridescenceMap,g.iridescenceMapTransform)),m.iridescenceThicknessMap&&(g.iridescenceThicknessMap.value=m.iridescenceThicknessMap,t(m.iridescenceThicknessMap,g.iridescenceThicknessMapTransform))),m.transmission>0&&(g.transmission.value=m.transmission,g.transmissionSamplerMap.value=_.texture,g.transmissionSamplerSize.value.set(_.width,_.height),m.transmissionMap&&(g.transmissionMap.value=m.transmissionMap,t(m.transmissionMap,g.transmissionMapTransform)),g.thickness.value=m.thickness,m.thicknessMap&&(g.thicknessMap.value=m.thicknessMap,t(m.thicknessMap,g.thicknessMapTransform)),g.attenuationDistance.value=m.attenuationDistance,g.attenuationColor.value.copy(m.attenuationColor)),m.anisotropy>0&&(g.anisotropyVector.value.set(m.anisotropy*Math.cos(m.anisotropyRotation),m.anisotropy*Math.sin(m.anisotropyRotation)),m.anisotropyMap&&(g.anisotropyMap.value=m.anisotropyMap,t(m.anisotropyMap,g.anisotropyMapTransform))),g.specularIntensity.value=m.specularIntensity,g.specularColor.value.copy(m.specularColor),m.specularColorMap&&(g.specularColorMap.value=m.specularColorMap,t(m.specularColorMap,g.specularColorMapTransform)),m.specularIntensityMap&&(g.specularIntensityMap.value=m.specularIntensityMap,t(m.specularIntensityMap,g.specularIntensityMapTransform))}function p(g,m){m.matcap&&(g.matcap.value=m.matcap)}function y(g,m){const _=e.get(m).light;g.referencePosition.value.setFromMatrixPosition(_.matrixWorld),g.nearDistance.value=_.shadow.camera.near,g.farDistance.value=_.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:s}}function zw(n,e,t,i){let s={},o={},r=[];const a=n.getParameter(n.MAX_UNIFORM_BUFFER_BINDINGS);function c(_,b){const v=b.program;i.uniformBlockBinding(_,v)}function l(_,b){let v=s[_.id];v===void 0&&(p(_),v=u(_),s[_.id]=v,_.addEventListener("dispose",g));const w=b.program;i.updateUBOMapping(_,w);const x=e.render.frame;o[_.id]!==x&&(h(_),o[_.id]=x)}function u(_){const b=d();_.__bindingPointIndex=b;const v=n.createBuffer(),w=_.__size,x=_.usage;return n.bindBuffer(n.UNIFORM_BUFFER,v),n.bufferData(n.UNIFORM_BUFFER,w,x),n.bindBuffer(n.UNIFORM_BUFFER,null),n.bindBufferBase(n.UNIFORM_BUFFER,b,v),v}function d(){for(let _=0;_<a;_++)if(r.indexOf(_)===-1)return r.push(_),_;return console.error("THREE.WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function h(_){const b=s[_.id],v=_.uniforms,w=_.__cache;n.bindBuffer(n.UNIFORM_BUFFER,b);for(let x=0,E=v.length;x<E;x++){const A=Array.isArray(v[x])?v[x]:[v[x]];for(let S=0,M=A.length;S<M;S++){const R=A[S];if(f(R,x,S,w)===!0){const N=R.__offset,k=Array.isArray(R.value)?R.value:[R.value];let V=0;for(let $=0;$<k.length;$++){const z=k[$],O=y(z);typeof z=="number"||typeof z=="boolean"?(R.__data[0]=z,n.bufferSubData(n.UNIFORM_BUFFER,N+V,R.__data)):z.isMatrix3?(R.__data[0]=z.elements[0],R.__data[1]=z.elements[1],R.__data[2]=z.elements[2],R.__data[3]=0,R.__data[4]=z.elements[3],R.__data[5]=z.elements[4],R.__data[6]=z.elements[5],R.__data[7]=0,R.__data[8]=z.elements[6],R.__data[9]=z.elements[7],R.__data[10]=z.elements[8],R.__data[11]=0):(z.toArray(R.__data,V),V+=O.storage/Float32Array.BYTES_PER_ELEMENT)}n.bufferSubData(n.UNIFORM_BUFFER,N,R.__data)}}}n.bindBuffer(n.UNIFORM_BUFFER,null)}function f(_,b,v,w){const x=_.value,E=b+"_"+v;if(w[E]===void 0)return typeof x=="number"||typeof x=="boolean"?w[E]=x:w[E]=x.clone(),!0;{const A=w[E];if(typeof x=="number"||typeof x=="boolean"){if(A!==x)return w[E]=x,!0}else if(A.equals(x)===!1)return A.copy(x),!0}return!1}function p(_){const b=_.uniforms;let v=0;const w=16;for(let E=0,A=b.length;E<A;E++){const S=Array.isArray(b[E])?b[E]:[b[E]];for(let M=0,R=S.length;M<R;M++){const N=S[M],k=Array.isArray(N.value)?N.value:[N.value];for(let V=0,$=k.length;V<$;V++){const z=k[V],O=y(z),W=v%w,le=W%O.boundary,ae=W+le;v+=le,ae!==0&&w-ae<O.storage&&(v+=w-ae),N.__data=new Float32Array(O.storage/Float32Array.BYTES_PER_ELEMENT),N.__offset=v,v+=O.storage}}}const x=v%w;return x>0&&(v+=w-x),_.__size=v,_.__cache={},this}function y(_){const b={boundary:0,storage:0};return typeof _=="number"||typeof _=="boolean"?(b.boundary=4,b.storage=4):_.isVector2?(b.boundary=8,b.storage=8):_.isVector3||_.isColor?(b.boundary=16,b.storage=12):_.isVector4?(b.boundary=16,b.storage=16):_.isMatrix3?(b.boundary=48,b.storage=48):_.isMatrix4?(b.boundary=64,b.storage=64):_.isTexture?console.warn("THREE.WebGLRenderer: Texture samplers can not be part of an uniforms group."):console.warn("THREE.WebGLRenderer: Unsupported uniform value type.",_),b}function g(_){const b=_.target;b.removeEventListener("dispose",g);const v=r.indexOf(b.__bindingPointIndex);r.splice(v,1),n.deleteBuffer(s[b.id]),delete s[b.id],delete o[b.id]}function m(){for(const _ in s)n.deleteBuffer(s[_]);r=[],s={},o={}}return{bind:c,update:l,dispose:m}}class Fw{constructor(e={}){const{canvas:t=Bb(),context:i=null,depth:s=!0,stencil:o=!1,alpha:r=!1,antialias:a=!1,premultipliedAlpha:c=!0,preserveDrawingBuffer:l=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:d=!1,reverseDepthBuffer:h=!1}=e;this.isWebGLRenderer=!0;let f;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");f=i.getContextAttributes().alpha}else f=r;const p=new Uint32Array(4),y=new Int32Array(4);let g=null,m=null;const _=[],b=[];this.domElement=t,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Ri,this.toneMappingExposure=1,this.transmissionResolutionScale=1;const v=this;let w=!1;this._outputColorSpace=Bt;let x=0,E=0,A=null,S=-1,M=null;const R=new Ot,N=new Ot;let k=null;const V=new Ze(0);let $=0,z=t.width,O=t.height,W=1,le=null,ae=null;const ge=new Ot(0,0,z,O),Fe=new Ot(0,0,z,O);let je=!1;const ee=new Kl;let ue=!1,Ee=!1;const ve=new Mt,Ie=new Mt,nt=new L,He=new Ot,rt={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};let mt=!1;function at(){return A===null?W:1}let D=i;function Tt(C,H){return t.getContext(C,H)}try{const C={alpha:!0,depth:s,stencil:o,antialias:a,premultipliedAlpha:c,preserveDrawingBuffer:l,powerPreference:u,failIfMajorPerformanceCaveat:d};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${zl}`),t.addEventListener("webglcontextlost",oe,!1),t.addEventListener("webglcontextrestored",Te,!1),t.addEventListener("webglcontextcreationerror",xe,!1),D===null){const H="webgl2";if(D=Tt(H,C),D===null)throw Tt(H)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(C){throw console.error("THREE.WebGLRenderer: "+C.message),C}let se,re,Q,ye,ne,P,T,F,J,te,j,Re,me,Ae,ct,fe,Pe,Ge,Ve,Ce,lt,qe,bt,B;function Se(){se=new Y1(D),se.init(),qe=new Iw(D,se),re=new V1(D,se,e,qe),Q=new Rw(D,se),re.reverseDepthBuffer&&h&&Q.buffers.depth.setReversed(!0),ye=new Q1(D),ne=new vw,P=new Lw(D,se,Q,ne,re,qe,ye),T=new $1(v),F=new j1(v),J=new oS(D),bt=new H1(D,J),te=new J1(D,J,ye,bt),j=new tT(D,te,J,ye),Ve=new eT(D,re,P),fe=new W1(ne),Re=new gw(v,T,F,se,re,bt,fe),me=new Ow(v,ne),Ae=new _w,ct=new ww(se),Ge=new F1(v,T,F,Q,j,f,c),Pe=new Cw(v,j,re),B=new zw(D,ye,re,Q),Ce=new G1(D,se,ye),lt=new K1(D,se,ye),ye.programs=Re.programs,v.capabilities=re,v.extensions=se,v.properties=ne,v.renderLists=Ae,v.shadowMap=Pe,v.state=Q,v.info=ye}Se();const K=new Uw(v,D);this.xr=K,this.getContext=function(){return D},this.getContextAttributes=function(){return D.getContextAttributes()},this.forceContextLoss=function(){const C=se.get("WEBGL_lose_context");C&&C.loseContext()},this.forceContextRestore=function(){const C=se.get("WEBGL_lose_context");C&&C.restoreContext()},this.getPixelRatio=function(){return W},this.setPixelRatio=function(C){C!==void 0&&(W=C,this.setSize(z,O,!1))},this.getSize=function(C){return C.set(z,O)},this.setSize=function(C,H,X=!0){if(K.isPresenting){console.warn("THREE.WebGLRenderer: Can't change size while VR device is presenting.");return}z=C,O=H,t.width=Math.floor(C*W),t.height=Math.floor(H*W),X===!0&&(t.style.width=C+"px",t.style.height=H+"px"),this.setViewport(0,0,C,H)},this.getDrawingBufferSize=function(C){return C.set(z*W,O*W).floor()},this.setDrawingBufferSize=function(C,H,X){z=C,O=H,W=X,t.width=Math.floor(C*X),t.height=Math.floor(H*X),this.setViewport(0,0,C,H)},this.getCurrentViewport=function(C){return C.copy(R)},this.getViewport=function(C){return C.copy(ge)},this.setViewport=function(C,H,X,q){C.isVector4?ge.set(C.x,C.y,C.z,C.w):ge.set(C,H,X,q),Q.viewport(R.copy(ge).multiplyScalar(W).round())},this.getScissor=function(C){return C.copy(Fe)},this.setScissor=function(C,H,X,q){C.isVector4?Fe.set(C.x,C.y,C.z,C.w):Fe.set(C,H,X,q),Q.scissor(N.copy(Fe).multiplyScalar(W).round())},this.getScissorTest=function(){return je},this.setScissorTest=function(C){Q.setScissorTest(je=C)},this.setOpaqueSort=function(C){le=C},this.setTransparentSort=function(C){ae=C},this.getClearColor=function(C){return C.copy(Ge.getClearColor())},this.setClearColor=function(){Ge.setClearColor(...arguments)},this.getClearAlpha=function(){return Ge.getClearAlpha()},this.setClearAlpha=function(){Ge.setClearAlpha(...arguments)},this.clear=function(C=!0,H=!0,X=!0){let q=0;if(C){let G=!1;if(A!==null){const pe=A.texture.format;G=pe===Zl||pe===$l||pe===Wl}if(G){const pe=A.texture.type,_e=pe===di||pe===ts||pe===No||pe===Uo||pe===Gl||pe===Vl,Me=Ge.getClearColor(),Le=Ge.getClearAlpha(),We=Me.r,Y=Me.g,ce=Me.b;_e?(p[0]=We,p[1]=Y,p[2]=ce,p[3]=Le,D.clearBufferuiv(D.COLOR,0,p)):(y[0]=We,y[1]=Y,y[2]=ce,y[3]=Le,D.clearBufferiv(D.COLOR,0,y))}else q|=D.COLOR_BUFFER_BIT}H&&(q|=D.DEPTH_BUFFER_BIT),X&&(q|=D.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),D.clear(q)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){t.removeEventListener("webglcontextlost",oe,!1),t.removeEventListener("webglcontextrestored",Te,!1),t.removeEventListener("webglcontextcreationerror",xe,!1),Ge.dispose(),Ae.dispose(),ct.dispose(),ne.dispose(),T.dispose(),F.dispose(),j.dispose(),bt.dispose(),B.dispose(),Re.dispose(),K.dispose(),K.removeEventListener("sessionstart",Yo),K.removeEventListener("sessionend",Jo),wn.stop()};function oe(C){C.preventDefault(),console.log("THREE.WebGLRenderer: Context Lost."),w=!0}function Te(){console.log("THREE.WebGLRenderer: Context Restored."),w=!1;const C=ye.autoReset,H=Pe.enabled,X=Pe.autoUpdate,q=Pe.needsUpdate,G=Pe.type;Se(),ye.autoReset=C,Pe.enabled=H,Pe.autoUpdate=X,Pe.needsUpdate=q,Pe.type=G}function xe(C){console.error("THREE.WebGLRenderer: A WebGL context could not be created. Reason: ",C.statusMessage)}function Xe(C){const H=C.target;H.removeEventListener("dispose",Xe),Ct(H)}function Ct(C){Xt(C),ne.remove(C)}function Xt(C){const H=ne.get(C).programs;H!==void 0&&(H.forEach(function(X){Re.releaseProgram(X)}),C.isShaderMaterial&&Re.releaseShaderCache(C))}this.renderBufferDirect=function(C,H,X,q,G,pe){H===null&&(H=rt);const _e=G.isMesh&&G.matrixWorld.determinant()<0,Me=eo(C,H,X,q,G);Q.setMaterial(q,_e);let Le=X.index,We=1;if(q.wireframe===!0){if(Le=te.getWireframeAttribute(X),Le===void 0)return;We=2}const Y=X.drawRange,ce=X.attributes.position;let Ne=Y.start*We,ze=(Y.start+Y.count)*We;pe!==null&&(Ne=Math.max(Ne,pe.start*We),ze=Math.min(ze,(pe.start+pe.count)*We)),Le!==null?(Ne=Math.max(Ne,0),ze=Math.min(ze,Le.count)):ce!=null&&(Ne=Math.max(Ne,0),ze=Math.min(ze,ce.count));const de=ze-Ne;if(de<0||de===1/0)return;bt.setup(G,q,Me,X,Le);let Ue,Be=Ce;if(Le!==null&&(Ue=J.get(Le),Be=lt,Be.setIndex(Ue)),G.isMesh)q.wireframe===!0?(Q.setLineWidth(q.wireframeLinewidth*at()),Be.setMode(D.LINES)):Be.setMode(D.TRIANGLES);else if(G.isLine){let De=q.linewidth;De===void 0&&(De=1),Q.setLineWidth(De*at()),G.isLineSegments?Be.setMode(D.LINES):G.isLineLoop?Be.setMode(D.LINE_LOOP):Be.setMode(D.LINE_STRIP)}else G.isPoints?Be.setMode(D.POINTS):G.isSprite&&Be.setMode(D.TRIANGLES);if(G.isBatchedMesh)if(G._multiDrawInstances!==null)Qr("THREE.WebGLRenderer: renderMultiDrawInstances has been deprecated and will be removed in r184. Append to renderMultiDraw arguments and use indirection."),Be.renderMultiDrawInstances(G._multiDrawStarts,G._multiDrawCounts,G._multiDrawCount,G._multiDrawInstances);else if(se.get("WEBGL_multi_draw"))Be.renderMultiDraw(G._multiDrawStarts,G._multiDrawCounts,G._multiDrawCount);else{const De=G._multiDrawStarts,wt=G._multiDrawCounts,Qe=G._multiDrawCount,Et=Le?J.get(Le).bytesPerElement:1,Pt=ne.get(q).currentProgram.getUniforms();for(let qt=0;qt<Qe;qt++)Pt.setValue(D,"_gl_DrawID",qt),Be.render(De[qt]/Et,wt[qt])}else if(G.isInstancedMesh)Be.renderInstances(Ne,de,G.count);else if(X.isInstancedBufferGeometry){const De=X._maxInstanceCount!==void 0?X._maxInstanceCount:1/0,wt=Math.min(X.instanceCount,De);Be.renderInstances(Ne,de,wt)}else Be.render(Ne,de)};function dt(C,H,X){C.transparent===!0&&C.side===Je&&C.forceSinglePass===!1?(C.side=on,C.needsUpdate=!0,cs(C,H,X),C.side=ki,C.needsUpdate=!0,cs(C,H,X),C.side=Je):cs(C,H,X)}this.compile=function(C,H,X=null){X===null&&(X=C),m=ct.get(X),m.init(H),b.push(m),X.traverseVisible(function(G){G.isLight&&G.layers.test(H.layers)&&(m.pushLight(G),G.castShadow&&m.pushShadow(G))}),C!==X&&C.traverseVisible(function(G){G.isLight&&G.layers.test(H.layers)&&(m.pushLight(G),G.castShadow&&m.pushShadow(G))}),m.setupLights();const q=new Set;return C.traverse(function(G){if(!(G.isMesh||G.isPoints||G.isLine||G.isSprite))return;const pe=G.material;if(pe)if(Array.isArray(pe))for(let _e=0;_e<pe.length;_e++){const Me=pe[_e];dt(Me,X,G),q.add(Me)}else dt(pe,X,G),q.add(pe)}),m=b.pop(),q},this.compileAsync=function(C,H,X=null){const q=this.compile(C,H,X);return new Promise(G=>{function pe(){if(q.forEach(function(_e){ne.get(_e).currentProgram.isReady()&&q.delete(_e)}),q.size===0){G(C);return}setTimeout(pe,10)}se.get("KHR_parallel_shader_compile")!==null?pe():setTimeout(pe,10)})};let _n=null;function Dn(C){_n&&_n(C)}function Yo(){wn.stop()}function Jo(){wn.start()}const wn=new Sp;wn.setAnimationLoop(Dn),typeof self<"u"&&wn.setContext(self),this.setAnimationLoop=function(C){_n=C,K.setAnimationLoop(C),C===null?wn.stop():wn.start()},K.addEventListener("sessionstart",Yo),K.addEventListener("sessionend",Jo),this.render=function(C,H){if(H!==void 0&&H.isCamera!==!0){console.error("THREE.WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(w===!0)return;if(C.matrixWorldAutoUpdate===!0&&C.updateMatrixWorld(),H.parent===null&&H.matrixWorldAutoUpdate===!0&&H.updateMatrixWorld(),K.enabled===!0&&K.isPresenting===!0&&(K.cameraAutoUpdate===!0&&K.updateCamera(H),H=K.getCamera()),C.isScene===!0&&C.onBeforeRender(v,C,H,A),m=ct.get(C,b.length),m.init(H),b.push(m),Ie.multiplyMatrices(H.projectionMatrix,H.matrixWorldInverse),ee.setFromProjectionMatrix(Ie),Ee=this.localClippingEnabled,ue=fe.init(this.clippingPlanes,Ee),g=Ae.get(C,_.length),g.init(),_.push(g),K.enabled===!0&&K.isPresenting===!0){const pe=v.xr.getDepthSensingMesh();pe!==null&&rs(pe,H,-1/0,v.sortObjects)}rs(C,H,0,v.sortObjects),g.finish(),v.sortObjects===!0&&g.sort(le,ae),mt=K.enabled===!1||K.isPresenting===!1||K.hasDepthSensing()===!1,mt&&Ge.addToRenderList(g,C),this.info.render.frame++,ue===!0&&fe.beginShadows();const X=m.state.shadowsArray;Pe.render(X,C,H),ue===!0&&fe.endShadows(),this.info.autoReset===!0&&this.info.reset();const q=g.opaque,G=g.transmissive;if(m.setupLights(),H.isArrayCamera){const pe=H.cameras;if(G.length>0)for(let _e=0,Me=pe.length;_e<Me;_e++){const Le=pe[_e];Qo(q,G,C,Le)}mt&&Ge.render(C);for(let _e=0,Me=pe.length;_e<Me;_e++){const Le=pe[_e];Ko(g,C,Le,Le.viewport)}}else G.length>0&&Qo(q,G,C,H),mt&&Ge.render(C),Ko(g,C,H);A!==null&&E===0&&(P.updateMultisampleRenderTarget(A),P.updateRenderTargetMipmap(A)),C.isScene===!0&&C.onAfterRender(v,C,H),bt.resetDefaultState(),S=-1,M=null,b.pop(),b.length>0?(m=b[b.length-1],ue===!0&&fe.setGlobalState(v.clippingPlanes,m.state.camera)):m=null,_.pop(),_.length>0?g=_[_.length-1]:g=null};function rs(C,H,X,q){if(C.visible===!1)return;if(C.layers.test(H.layers)){if(C.isGroup)X=C.renderOrder;else if(C.isLOD)C.autoUpdate===!0&&C.update(H);else if(C.isLight)m.pushLight(C),C.castShadow&&m.pushShadow(C);else if(C.isSprite){if(!C.frustumCulled||ee.intersectsSprite(C)){q&&He.setFromMatrixPosition(C.matrixWorld).applyMatrix4(Ie);const _e=j.update(C),Me=C.material;Me.visible&&g.push(C,_e,Me,X,He.z,null)}}else if((C.isMesh||C.isLine||C.isPoints)&&(!C.frustumCulled||ee.intersectsObject(C))){const _e=j.update(C),Me=C.material;if(q&&(C.boundingSphere!==void 0?(C.boundingSphere===null&&C.computeBoundingSphere(),He.copy(C.boundingSphere.center)):(_e.boundingSphere===null&&_e.computeBoundingSphere(),He.copy(_e.boundingSphere.center)),He.applyMatrix4(C.matrixWorld).applyMatrix4(Ie)),Array.isArray(Me)){const Le=_e.groups;for(let We=0,Y=Le.length;We<Y;We++){const ce=Le[We],Ne=Me[ce.materialIndex];Ne&&Ne.visible&&g.push(C,_e,Ne,X,He.z,ce)}}else Me.visible&&g.push(C,_e,Me,X,He.z,null)}}const pe=C.children;for(let _e=0,Me=pe.length;_e<Me;_e++)rs(pe[_e],H,X,q)}function Ko(C,H,X,q){const G=C.opaque,pe=C.transmissive,_e=C.transparent;m.setupLightsView(X),ue===!0&&fe.setGlobalState(v.clippingPlanes,X),q&&Q.viewport(R.copy(q)),G.length>0&&as(G,H,X),pe.length>0&&as(pe,H,X),_e.length>0&&as(_e,H,X),Q.buffers.depth.setTest(!0),Q.buffers.depth.setMask(!0),Q.buffers.color.setMask(!0),Q.setPolygonOffset(!1)}function Qo(C,H,X,q){if((X.isScene===!0?X.overrideMaterial:null)!==null)return;m.state.transmissionRenderTarget[q.id]===void 0&&(m.state.transmissionRenderTarget[q.id]=new ns(1,1,{generateMipmaps:!0,type:se.has("EXT_color_buffer_half_float")||se.has("EXT_color_buffer_float")?$o:di,minFilter:Yi,samples:4,stencilBuffer:o,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:pt.workingColorSpace}));const pe=m.state.transmissionRenderTarget[q.id],_e=q.viewport||R;pe.setSize(_e.z*v.transmissionResolutionScale,_e.w*v.transmissionResolutionScale);const Me=v.getRenderTarget();v.setRenderTarget(pe),v.getClearColor(V),$=v.getClearAlpha(),$<1&&v.setClearColor(16777215,.5),v.clear(),mt&&Ge.render(X);const Le=v.toneMapping;v.toneMapping=Ri;const We=q.viewport;if(q.viewport!==void 0&&(q.viewport=void 0),m.setupLightsView(q),ue===!0&&fe.setGlobalState(v.clippingPlanes,q),as(C,X,q),P.updateMultisampleRenderTarget(pe),P.updateRenderTargetMipmap(pe),se.has("WEBGL_multisampled_render_to_texture")===!1){let Y=!1;for(let ce=0,Ne=H.length;ce<Ne;ce++){const ze=H[ce],de=ze.object,Ue=ze.geometry,Be=ze.material,De=ze.group;if(Be.side===Je&&de.layers.test(q.layers)){const wt=Be.side;Be.side=on,Be.needsUpdate=!0,er(de,X,q,Ue,Be,De),Be.side=wt,Be.needsUpdate=!0,Y=!0}}Y===!0&&(P.updateMultisampleRenderTarget(pe),P.updateRenderTargetMipmap(pe))}v.setRenderTarget(Me),v.setClearColor(V,$),We!==void 0&&(q.viewport=We),v.toneMapping=Le}function as(C,H,X){const q=H.isScene===!0?H.overrideMaterial:null;for(let G=0,pe=C.length;G<pe;G++){const _e=C[G],Me=_e.object,Le=_e.geometry,We=_e.group;let Y=_e.material;Y.allowOverride===!0&&q!==null&&(Y=q),Me.layers.test(X.layers)&&er(Me,H,X,Le,Y,We)}}function er(C,H,X,q,G,pe){C.onBeforeRender(v,H,X,q,G,pe),C.modelViewMatrix.multiplyMatrices(X.matrixWorldInverse,C.matrixWorld),C.normalMatrix.getNormalMatrix(C.modelViewMatrix),G.onBeforeRender(v,H,X,q,C,pe),G.transparent===!0&&G.side===Je&&G.forceSinglePass===!1?(G.side=on,G.needsUpdate=!0,v.renderBufferDirect(X,H,q,G,C,pe),G.side=ki,G.needsUpdate=!0,v.renderBufferDirect(X,H,q,G,C,pe),G.side=Je):v.renderBufferDirect(X,H,q,G,C,pe),C.onAfterRender(v,H,X,q,G,pe)}function cs(C,H,X){H.isScene!==!0&&(H=rt);const q=ne.get(C),G=m.state.lights,pe=m.state.shadowsArray,_e=G.state.version,Me=Re.getParameters(C,G.state,pe,H,X),Le=Re.getProgramCacheKey(Me);let We=q.programs;q.environment=C.isMeshStandardMaterial?H.environment:null,q.fog=H.fog,q.envMap=(C.isMeshStandardMaterial?F:T).get(C.envMap||q.environment),q.envMapRotation=q.environment!==null&&C.envMap===null?H.environmentRotation:C.envMapRotation,We===void 0&&(C.addEventListener("dispose",Xe),We=new Map,q.programs=We);let Y=We.get(Le);if(Y!==void 0){if(q.currentProgram===Y&&q.lightsStateVersion===_e)return ls(C,Me),Y}else Me.uniforms=Re.getUniforms(C),C.onBeforeCompile(Me,v),Y=Re.acquireProgram(Me,Le),We.set(Le,Y),q.uniforms=Me.uniforms;const ce=q.uniforms;return(!C.isShaderMaterial&&!C.isRawShaderMaterial||C.clipping===!0)&&(ce.clippingPlanes=fe.uniform),ls(C,Me),q.needsLights=no(C),q.lightsStateVersion=_e,q.needsLights&&(ce.ambientLightColor.value=G.state.ambient,ce.lightProbe.value=G.state.probe,ce.directionalLights.value=G.state.directional,ce.directionalLightShadows.value=G.state.directionalShadow,ce.spotLights.value=G.state.spot,ce.spotLightShadows.value=G.state.spotShadow,ce.rectAreaLights.value=G.state.rectArea,ce.ltc_1.value=G.state.rectAreaLTC1,ce.ltc_2.value=G.state.rectAreaLTC2,ce.pointLights.value=G.state.point,ce.pointLightShadows.value=G.state.pointShadow,ce.hemisphereLights.value=G.state.hemi,ce.directionalShadowMap.value=G.state.directionalShadowMap,ce.directionalShadowMatrix.value=G.state.directionalShadowMatrix,ce.spotShadowMap.value=G.state.spotShadowMap,ce.spotLightMatrix.value=G.state.spotLightMatrix,ce.spotLightMap.value=G.state.spotLightMap,ce.pointShadowMap.value=G.state.pointShadowMap,ce.pointShadowMatrix.value=G.state.pointShadowMatrix),q.currentProgram=Y,q.uniformsList=null,Y}function tr(C){if(C.uniformsList===null){const H=C.currentProgram.getUniforms();C.uniformsList=ea.seqWithValue(H.seq,C.uniforms)}return C.uniformsList}function ls(C,H){const X=ne.get(C);X.outputColorSpace=H.outputColorSpace,X.batching=H.batching,X.batchingColor=H.batchingColor,X.instancing=H.instancing,X.instancingColor=H.instancingColor,X.instancingMorph=H.instancingMorph,X.skinning=H.skinning,X.morphTargets=H.morphTargets,X.morphNormals=H.morphNormals,X.morphColors=H.morphColors,X.morphTargetsCount=H.morphTargetsCount,X.numClippingPlanes=H.numClippingPlanes,X.numIntersection=H.numClipIntersection,X.vertexAlphas=H.vertexAlphas,X.vertexTangents=H.vertexTangents,X.toneMapping=H.toneMapping}function eo(C,H,X,q,G){H.isScene!==!0&&(H=rt),P.resetTextureUnits();const pe=H.fog,_e=q.isMeshStandardMaterial?H.environment:null,Me=A===null?v.outputColorSpace:A.isXRRenderTarget===!0?A.texture.colorSpace:Xs,Le=(q.isMeshStandardMaterial?F:T).get(q.envMap||_e),We=q.vertexColors===!0&&!!X.attributes.color&&X.attributes.color.itemSize===4,Y=!!X.attributes.tangent&&(!!q.normalMap||q.anisotropy>0),ce=!!X.morphAttributes.position,Ne=!!X.morphAttributes.normal,ze=!!X.morphAttributes.color;let de=Ri;q.toneMapped&&(A===null||A.isXRRenderTarget===!0)&&(de=v.toneMapping);const Ue=X.morphAttributes.position||X.morphAttributes.normal||X.morphAttributes.color,Be=Ue!==void 0?Ue.length:0,De=ne.get(q),wt=m.state.lights;if(ue===!0&&(Ee===!0||C!==M)){const Ht=C===M&&q.id===S;fe.setState(q,C,Ht)}let Qe=!1;q.version===De.__version?(De.needsLights&&De.lightsStateVersion!==wt.state.version||De.outputColorSpace!==Me||G.isBatchedMesh&&De.batching===!1||!G.isBatchedMesh&&De.batching===!0||G.isBatchedMesh&&De.batchingColor===!0&&G.colorTexture===null||G.isBatchedMesh&&De.batchingColor===!1&&G.colorTexture!==null||G.isInstancedMesh&&De.instancing===!1||!G.isInstancedMesh&&De.instancing===!0||G.isSkinnedMesh&&De.skinning===!1||!G.isSkinnedMesh&&De.skinning===!0||G.isInstancedMesh&&De.instancingColor===!0&&G.instanceColor===null||G.isInstancedMesh&&De.instancingColor===!1&&G.instanceColor!==null||G.isInstancedMesh&&De.instancingMorph===!0&&G.morphTexture===null||G.isInstancedMesh&&De.instancingMorph===!1&&G.morphTexture!==null||De.envMap!==Le||q.fog===!0&&De.fog!==pe||De.numClippingPlanes!==void 0&&(De.numClippingPlanes!==fe.numPlanes||De.numIntersection!==fe.numIntersection)||De.vertexAlphas!==We||De.vertexTangents!==Y||De.morphTargets!==ce||De.morphNormals!==Ne||De.morphColors!==ze||De.toneMapping!==de||De.morphTargetsCount!==Be)&&(Qe=!0):(Qe=!0,De.__version=q.version);let Et=De.currentProgram;Qe===!0&&(Et=cs(q,H,G));let Pt=!1,qt=!1,pi=!1;const yt=Et.getUniforms(),rn=De.uniforms;if(Q.useProgram(Et.program)&&(Pt=!0,qt=!0,pi=!0),q.id!==S&&(S=q.id,qt=!0),Pt||M!==C){Q.buffers.depth.getReversed()?(ve.copy(C.projectionMatrix),zb(ve),Fb(ve),yt.setValue(D,"projectionMatrix",ve)):yt.setValue(D,"projectionMatrix",C.projectionMatrix),yt.setValue(D,"viewMatrix",C.matrixWorldInverse);const Wt=yt.map.cameraPosition;Wt!==void 0&&Wt.setValue(D,nt.setFromMatrixPosition(C.matrixWorld)),re.logarithmicDepthBuffer&&yt.setValue(D,"logDepthBufFC",2/(Math.log(C.far+1)/Math.LN2)),(q.isMeshPhongMaterial||q.isMeshToonMaterial||q.isMeshLambertMaterial||q.isMeshBasicMaterial||q.isMeshStandardMaterial||q.isShaderMaterial)&&yt.setValue(D,"isOrthographic",C.isOrthographicCamera===!0),M!==C&&(M=C,qt=!0,pi=!0)}if(G.isSkinnedMesh){yt.setOptional(D,G,"bindMatrix"),yt.setOptional(D,G,"bindMatrixInverse");const Ht=G.skeleton;Ht&&(Ht.boneTexture===null&&Ht.computeBoneTexture(),yt.setValue(D,"boneTexture",Ht.boneTexture,P))}G.isBatchedMesh&&(yt.setOptional(D,G,"batchingTexture"),yt.setValue(D,"batchingTexture",G._matricesTexture,P),yt.setOptional(D,G,"batchingIdTexture"),yt.setValue(D,"batchingIdTexture",G._indirectTexture,P),yt.setOptional(D,G,"batchingColorTexture"),G._colorsTexture!==null&&yt.setValue(D,"batchingColorTexture",G._colorsTexture,P));const Qt=X.morphAttributes;if((Qt.position!==void 0||Qt.normal!==void 0||Qt.color!==void 0)&&Ve.update(G,X,Et),(qt||De.receiveShadow!==G.receiveShadow)&&(De.receiveShadow=G.receiveShadow,yt.setValue(D,"receiveShadow",G.receiveShadow)),q.isMeshGouraudMaterial&&q.envMap!==null&&(rn.envMap.value=Le,rn.flipEnvMap.value=Le.isCubeTexture&&Le.isRenderTargetTexture===!1?-1:1),q.isMeshStandardMaterial&&q.envMap===null&&H.environment!==null&&(rn.envMapIntensity.value=H.environmentIntensity),qt&&(yt.setValue(D,"toneMappingExposure",v.toneMappingExposure),De.needsLights&&to(rn,pi),pe&&q.fog===!0&&me.refreshFogUniforms(rn,pe),me.refreshMaterialUniforms(rn,q,W,O,m.state.transmissionRenderTarget[C.id]),ea.upload(D,tr(De),rn,P)),q.isShaderMaterial&&q.uniformsNeedUpdate===!0&&(ea.upload(D,tr(De),rn,P),q.uniformsNeedUpdate=!1),q.isSpriteMaterial&&yt.setValue(D,"center",G.center),yt.setValue(D,"modelViewMatrix",G.modelViewMatrix),yt.setValue(D,"normalMatrix",G.normalMatrix),yt.setValue(D,"modelMatrix",G.matrixWorld),q.isShaderMaterial||q.isRawShaderMaterial){const Ht=q.uniformsGroups;for(let Wt=0,hs=Ht.length;Wt<hs;Wt++){const jt=Ht[Wt];B.update(jt,Et),B.bind(jt,Et)}}return Et}function to(C,H){C.ambientLightColor.needsUpdate=H,C.lightProbe.needsUpdate=H,C.directionalLights.needsUpdate=H,C.directionalLightShadows.needsUpdate=H,C.pointLights.needsUpdate=H,C.pointLightShadows.needsUpdate=H,C.spotLights.needsUpdate=H,C.spotLightShadows.needsUpdate=H,C.rectAreaLights.needsUpdate=H,C.hemisphereLights.needsUpdate=H}function no(C){return C.isMeshLambertMaterial||C.isMeshToonMaterial||C.isMeshPhongMaterial||C.isMeshStandardMaterial||C.isShadowMaterial||C.isShaderMaterial&&C.lights===!0}this.getActiveCubeFace=function(){return x},this.getActiveMipmapLevel=function(){return E},this.getRenderTarget=function(){return A},this.setRenderTargetTextures=function(C,H,X){const q=ne.get(C);q.__autoAllocateDepthBuffer=C.resolveDepthBuffer===!1,q.__autoAllocateDepthBuffer===!1&&(q.__useRenderToTexture=!1),ne.get(C.texture).__webglTexture=H,ne.get(C.depthTexture).__webglTexture=q.__autoAllocateDepthBuffer?void 0:X,q.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(C,H){const X=ne.get(C);X.__webglFramebuffer=H,X.__useDefaultFramebuffer=H===void 0};const io=D.createFramebuffer();this.setRenderTarget=function(C,H=0,X=0){A=C,x=H,E=X;let q=!0,G=null,pe=!1,_e=!1;if(C){const Le=ne.get(C);if(Le.__useDefaultFramebuffer!==void 0)Q.bindFramebuffer(D.FRAMEBUFFER,null),q=!1;else if(Le.__webglFramebuffer===void 0)P.setupRenderTarget(C);else if(Le.__hasExternalTextures)P.rebindTextures(C,ne.get(C.texture).__webglTexture,ne.get(C.depthTexture).__webglTexture);else if(C.depthBuffer){const ce=C.depthTexture;if(Le.__boundDepthTexture!==ce){if(ce!==null&&ne.has(ce)&&(C.width!==ce.image.width||C.height!==ce.image.height))throw new Error("WebGLRenderTarget: Attached DepthTexture is initialized to the incorrect size.");P.setupDepthRenderbuffer(C)}}const We=C.texture;(We.isData3DTexture||We.isDataArrayTexture||We.isCompressedArrayTexture)&&(_e=!0);const Y=ne.get(C).__webglFramebuffer;C.isWebGLCubeRenderTarget?(Array.isArray(Y[H])?G=Y[H][X]:G=Y[H],pe=!0):C.samples>0&&P.useMultisampledRTT(C)===!1?G=ne.get(C).__webglMultisampledFramebuffer:Array.isArray(Y)?G=Y[X]:G=Y,R.copy(C.viewport),N.copy(C.scissor),k=C.scissorTest}else R.copy(ge).multiplyScalar(W).floor(),N.copy(Fe).multiplyScalar(W).floor(),k=je;if(X!==0&&(G=io),Q.bindFramebuffer(D.FRAMEBUFFER,G)&&q&&Q.drawBuffers(C,G),Q.viewport(R),Q.scissor(N),Q.setScissorTest(k),pe){const Le=ne.get(C.texture);D.framebufferTexture2D(D.FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_CUBE_MAP_POSITIVE_X+H,Le.__webglTexture,X)}else if(_e){const Le=ne.get(C.texture),We=H;D.framebufferTextureLayer(D.FRAMEBUFFER,D.COLOR_ATTACHMENT0,Le.__webglTexture,X,We)}else if(C!==null&&X!==0){const Le=ne.get(C.texture);D.framebufferTexture2D(D.FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_2D,Le.__webglTexture,X)}S=-1},this.readRenderTargetPixels=function(C,H,X,q,G,pe,_e){if(!(C&&C.isWebGLRenderTarget)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Me=ne.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&_e!==void 0&&(Me=Me[_e]),Me){Q.bindFramebuffer(D.FRAMEBUFFER,Me);try{const Le=C.texture,We=Le.format,Y=Le.type;if(!re.textureFormatReadable(We)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!re.textureTypeReadable(Y)){console.error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}H>=0&&H<=C.width-q&&X>=0&&X<=C.height-G&&D.readPixels(H,X,q,G,qe.convert(We),qe.convert(Y),pe)}finally{const Le=A!==null?ne.get(A).__webglFramebuffer:null;Q.bindFramebuffer(D.FRAMEBUFFER,Le)}}},this.readRenderTargetPixelsAsync=async function(C,H,X,q,G,pe,_e){if(!(C&&C.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Me=ne.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&_e!==void 0&&(Me=Me[_e]),Me)if(H>=0&&H<=C.width-q&&X>=0&&X<=C.height-G){Q.bindFramebuffer(D.FRAMEBUFFER,Me);const Le=C.texture,We=Le.format,Y=Le.type;if(!re.textureFormatReadable(We))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!re.textureTypeReadable(Y))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");const ce=D.createBuffer();D.bindBuffer(D.PIXEL_PACK_BUFFER,ce),D.bufferData(D.PIXEL_PACK_BUFFER,pe.byteLength,D.STREAM_READ),D.readPixels(H,X,q,G,qe.convert(We),qe.convert(Y),0);const Ne=A!==null?ne.get(A).__webglFramebuffer:null;Q.bindFramebuffer(D.FRAMEBUFFER,Ne);const ze=D.fenceSync(D.SYNC_GPU_COMMANDS_COMPLETE,0);return D.flush(),await Ob(D,ze,4),D.bindBuffer(D.PIXEL_PACK_BUFFER,ce),D.getBufferSubData(D.PIXEL_PACK_BUFFER,0,pe),D.deleteBuffer(ce),D.deleteSync(ze),pe}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(C,H=null,X=0){const q=Math.pow(2,-X),G=Math.floor(C.image.width*q),pe=Math.floor(C.image.height*q),_e=H!==null?H.x:0,Me=H!==null?H.y:0;P.setTexture2D(C,0),D.copyTexSubImage2D(D.TEXTURE_2D,X,0,0,_e,Me,G,pe),Q.unbindTexture()};const so=D.createFramebuffer(),us=D.createFramebuffer();this.copyTextureToTexture=function(C,H,X=null,q=null,G=0,pe=null){pe===null&&(G!==0?(Qr("WebGLRenderer: copyTextureToTexture function signature has changed to support src and dst mipmap levels."),pe=G,G=0):pe=0);let _e,Me,Le,We,Y,ce,Ne,ze,de;const Ue=C.isCompressedTexture?C.mipmaps[pe]:C.image;if(X!==null)_e=X.max.x-X.min.x,Me=X.max.y-X.min.y,Le=X.isBox3?X.max.z-X.min.z:1,We=X.min.x,Y=X.min.y,ce=X.isBox3?X.min.z:0;else{const Qt=Math.pow(2,-G);_e=Math.floor(Ue.width*Qt),Me=Math.floor(Ue.height*Qt),C.isDataArrayTexture?Le=Ue.depth:C.isData3DTexture?Le=Math.floor(Ue.depth*Qt):Le=1,We=0,Y=0,ce=0}q!==null?(Ne=q.x,ze=q.y,de=q.z):(Ne=0,ze=0,de=0);const Be=qe.convert(H.format),De=qe.convert(H.type);let wt;H.isData3DTexture?(P.setTexture3D(H,0),wt=D.TEXTURE_3D):H.isDataArrayTexture||H.isCompressedArrayTexture?(P.setTexture2DArray(H,0),wt=D.TEXTURE_2D_ARRAY):(P.setTexture2D(H,0),wt=D.TEXTURE_2D),D.pixelStorei(D.UNPACK_FLIP_Y_WEBGL,H.flipY),D.pixelStorei(D.UNPACK_PREMULTIPLY_ALPHA_WEBGL,H.premultiplyAlpha),D.pixelStorei(D.UNPACK_ALIGNMENT,H.unpackAlignment);const Qe=D.getParameter(D.UNPACK_ROW_LENGTH),Et=D.getParameter(D.UNPACK_IMAGE_HEIGHT),Pt=D.getParameter(D.UNPACK_SKIP_PIXELS),qt=D.getParameter(D.UNPACK_SKIP_ROWS),pi=D.getParameter(D.UNPACK_SKIP_IMAGES);D.pixelStorei(D.UNPACK_ROW_LENGTH,Ue.width),D.pixelStorei(D.UNPACK_IMAGE_HEIGHT,Ue.height),D.pixelStorei(D.UNPACK_SKIP_PIXELS,We),D.pixelStorei(D.UNPACK_SKIP_ROWS,Y),D.pixelStorei(D.UNPACK_SKIP_IMAGES,ce);const yt=C.isDataArrayTexture||C.isData3DTexture,rn=H.isDataArrayTexture||H.isData3DTexture;if(C.isDepthTexture){const Qt=ne.get(C),Ht=ne.get(H),Wt=ne.get(Qt.__renderTarget),hs=ne.get(Ht.__renderTarget);Q.bindFramebuffer(D.READ_FRAMEBUFFER,Wt.__webglFramebuffer),Q.bindFramebuffer(D.DRAW_FRAMEBUFFER,hs.__webglFramebuffer);for(let jt=0;jt<Le;jt++)yt&&(D.framebufferTextureLayer(D.READ_FRAMEBUFFER,D.COLOR_ATTACHMENT0,ne.get(C).__webglTexture,G,ce+jt),D.framebufferTextureLayer(D.DRAW_FRAMEBUFFER,D.COLOR_ATTACHMENT0,ne.get(H).__webglTexture,pe,de+jt)),D.blitFramebuffer(We,Y,_e,Me,Ne,ze,_e,Me,D.DEPTH_BUFFER_BIT,D.NEAREST);Q.bindFramebuffer(D.READ_FRAMEBUFFER,null),Q.bindFramebuffer(D.DRAW_FRAMEBUFFER,null)}else if(G!==0||C.isRenderTargetTexture||ne.has(C)){const Qt=ne.get(C),Ht=ne.get(H);Q.bindFramebuffer(D.READ_FRAMEBUFFER,so),Q.bindFramebuffer(D.DRAW_FRAMEBUFFER,us);for(let Wt=0;Wt<Le;Wt++)yt?D.framebufferTextureLayer(D.READ_FRAMEBUFFER,D.COLOR_ATTACHMENT0,Qt.__webglTexture,G,ce+Wt):D.framebufferTexture2D(D.READ_FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_2D,Qt.__webglTexture,G),rn?D.framebufferTextureLayer(D.DRAW_FRAMEBUFFER,D.COLOR_ATTACHMENT0,Ht.__webglTexture,pe,de+Wt):D.framebufferTexture2D(D.DRAW_FRAMEBUFFER,D.COLOR_ATTACHMENT0,D.TEXTURE_2D,Ht.__webglTexture,pe),G!==0?D.blitFramebuffer(We,Y,_e,Me,Ne,ze,_e,Me,D.COLOR_BUFFER_BIT,D.NEAREST):rn?D.copyTexSubImage3D(wt,pe,Ne,ze,de+Wt,We,Y,_e,Me):D.copyTexSubImage2D(wt,pe,Ne,ze,We,Y,_e,Me);Q.bindFramebuffer(D.READ_FRAMEBUFFER,null),Q.bindFramebuffer(D.DRAW_FRAMEBUFFER,null)}else rn?C.isDataTexture||C.isData3DTexture?D.texSubImage3D(wt,pe,Ne,ze,de,_e,Me,Le,Be,De,Ue.data):H.isCompressedArrayTexture?D.compressedTexSubImage3D(wt,pe,Ne,ze,de,_e,Me,Le,Be,Ue.data):D.texSubImage3D(wt,pe,Ne,ze,de,_e,Me,Le,Be,De,Ue):C.isDataTexture?D.texSubImage2D(D.TEXTURE_2D,pe,Ne,ze,_e,Me,Be,De,Ue.data):C.isCompressedTexture?D.compressedTexSubImage2D(D.TEXTURE_2D,pe,Ne,ze,Ue.width,Ue.height,Be,Ue.data):D.texSubImage2D(D.TEXTURE_2D,pe,Ne,ze,_e,Me,Be,De,Ue);D.pixelStorei(D.UNPACK_ROW_LENGTH,Qe),D.pixelStorei(D.UNPACK_IMAGE_HEIGHT,Et),D.pixelStorei(D.UNPACK_SKIP_PIXELS,Pt),D.pixelStorei(D.UNPACK_SKIP_ROWS,qt),D.pixelStorei(D.UNPACK_SKIP_IMAGES,pi),pe===0&&H.generateMipmaps&&D.generateMipmap(wt),Q.unbindTexture()},this.copyTextureToTexture3D=function(C,H,X=null,q=null,G=0){return Qr('WebGLRenderer: copyTextureToTexture3D function has been deprecated. Use "copyTextureToTexture" instead.'),this.copyTextureToTexture(C,H,X,q,G)},this.initRenderTarget=function(C){ne.get(C).__webglFramebuffer===void 0&&P.setupRenderTarget(C)},this.initTexture=function(C){C.isCubeTexture?P.setTextureCube(C,0):C.isData3DTexture?P.setTexture3D(C,0):C.isDataArrayTexture||C.isCompressedArrayTexture?P.setTexture2DArray(C,0):P.setTexture2D(C,0),Q.unbindTexture()},this.resetState=function(){x=0,E=0,A=null,Q.reset(),bt.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return ci}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;const t=this.getContext();t.drawingBufferColorSpace=pt._getDrawingBufferColorSpace(e),t.unpackColorSpace=pt._getUnpackColorSpace()}}function ii(n){const e=Math.sin(n*127.1+311.7)*43758.5453123;return e-Math.floor(e)}function Hw(){const e=document.createElement("canvas");e.width=512,e.height=512;const t=e.getContext("2d"),i=document.createElement("canvas");i.width=512,i.height=512;const s=i.getContext("2d");t.fillStyle="#f6dca9",t.fillRect(0,0,512,512),s.fillStyle="#808080",s.fillRect(0,0,512,512);for(let c=0;c<28;c++){const l=ii(c*3.1)*512,u=ii(c*7.3+2)*512,d=55+ii(c*11.7)*75,f=c%2===0?"rgba(232, 184, 118, 0.22)":"rgba(255, 244, 214, 0.26)";for(const p of[-512,0,512])for(const y of[-512,0,512]){const g=t.createRadialGradient(l+p,u+y,4,l+p,u+y,d);g.addColorStop(0,f),g.addColorStop(1,"rgba(246, 220, 169, 0)"),t.fillStyle=g,t.beginPath(),t.arc(l+p,u+y,d,0,Math.PI*2),t.fill()}}const o=12;for(let c=0;c<o;c++){const l=c/o*512;t.beginPath(),s.beginPath();for(let u=0;u<=512;u+=8){const d=u/512*Math.PI*2,h=l+Math.sin(d*2+c*.9)*5.5+Math.cos(d+c)*2.5;u===0?(t.moveTo(u,h),s.moveTo(u,h)):(t.lineTo(u,h),s.lineTo(u,h))}t.strokeStyle="rgba(214, 162, 98, 0.20)",t.lineWidth=5,t.stroke(),t.strokeStyle="rgba(255, 248, 226, 0.22)",t.lineWidth=2.5,t.stroke(),s.strokeStyle="rgba(215, 215, 215, 0.45)",s.lineWidth=7,s.stroke()}for(let c=0;c<4200;c++){const l=ii(c*1.13+.5)*512,u=ii(c*2.71+4.2)*512,d=1.4+ii(c*5.3)*1.8,h=c%7;h===0?(t.fillStyle="rgba(255, 252, 238, 0.45)",s.fillStyle="rgba(225, 225, 225, 0.35)"):h<4?(t.fillStyle="rgba(206, 156, 94, 0.24)",s.fillStyle="rgba(95, 95, 95, 0.32)"):(t.fillStyle="rgba(240, 200, 140, 0.26)",s.fillStyle="rgba(155, 155, 155, 0.25)"),t.fillRect(l,u,d,d),s.fillRect(l,u,d,d)}for(let c=0;c<22;c++){const l=ii(c*19.3+8)*512,u=ii(c*29.1+3)*512;t.fillStyle=c%2===0?"rgba(255, 245, 235, 0.55)":"rgba(224, 175, 128, 0.45)",t.beginPath(),t.ellipse(l,u,3.2,2,ii(c)*Math.PI,0,Math.PI*2),t.fill()}const r=new Ln(e);r.wrapS=gn,r.wrapT=gn,r.repeat.set(14,14),r.colorSpace=Bt,r.anisotropy=4;const a=new Ln(i);return a.wrapS=gn,a.wrapT=gn,a.repeat.set(14,14),a.anisotropy=4,{map:r,bumpMap:a}}function Ap(){const t=document.createElement("canvas");t.width=512,t.height=256;const i=t.getContext("2d"),s=i.createLinearGradient(0,0,0,256);s.addColorStop(0,"#1462c4"),s.addColorStop(.24,"#2d93ee"),s.addColorStop(.42,"#69c9f9"),s.addColorStop(.51,"#b5f0fb"),s.addColorStop(.56,"#fff2c9"),s.addColorStop(.68,"#ffdca4"),s.addColorStop(1,"#2a8ab8"),i.fillStyle=s,i.fillRect(0,0,512,256);const o=512*.65,r=256*.41,a=i.createRadialGradient(o,r,6,o,r,135);a.addColorStop(0,"rgba(255, 251, 224, 0.85)"),a.addColorStop(.25,"rgba(255, 236, 173, 0.42)"),a.addColorStop(.65,"rgba(255, 220, 145, 0.12)"),a.addColorStop(1,"rgba(255, 220, 145, 0)"),i.fillStyle=a,i.fillRect(0,0,512,256);const c=new Ln(t);return c.colorSpace=Bt,c}function Gw(){const e=document.createElement("canvas");e.width=128,e.height=128;const t=e.getContext("2d");t.clearRect(0,0,128,128);const i=32;t.strokeStyle="rgba(246, 250, 255, 0.9)",t.lineWidth=4;for(let o=0;o<=128;o+=i)t.beginPath(),t.moveTo(o,0),t.lineTo(o,128),t.stroke(),t.beginPath(),t.moveTo(0,o),t.lineTo(128,o),t.stroke();t.fillStyle="rgba(255, 255, 255, 0.96)";for(let o=0;o<=128;o+=i)for(let r=0;r<=128;r+=i)t.beginPath(),t.arc(o,r,3.2,0,Math.PI*2),t.fill();const s=new Ln(e);return s.wrapS=gn,s.wrapT=gn,s.repeat.set(22,2.6),s.colorSpace=Bt,s.anisotropy=4,s}function Vw(n="#d9a066",e="#b07442"){const s=document.createElement("canvas");s.width=256,s.height=256;const o=s.getContext("2d");o.fillStyle=n,o.fillRect(0,0,256,256);const r=4,a=256/r;for(let l=0;l<r;l++){const u=l*a;o.fillStyle=l%2===0?"rgba(255, 240, 210, 0.1)":"rgba(90, 50, 20, 0.08)",o.fillRect(0,u,256,a),o.strokeStyle=e,o.globalAlpha=.28,o.lineWidth=2;for(let d=0;d<6;d++){const h=u+8+d*((a-16)/5);o.beginPath();for(let f=0;f<=256;f+=16){const p=Math.sin(f/256*Math.PI*2+l*1.4+d)*2.2;f===0?o.moveTo(f,h+p):o.lineTo(f,h+p)}o.stroke()}o.globalAlpha=1,o.fillStyle="rgba(65, 38, 16, 0.42)",o.fillRect(0,u,256,3),o.fillStyle="rgba(255, 245, 225, 0.16)",o.fillRect(0,u+3,256,2)}const c=new Ln(s);return c.wrapS=gn,c.wrapT=gn,c.repeat.set(3,1),c.colorSpace=Bt,c.anisotropy=4,c}function ta(n,e,t=4){const o=document.createElement("canvas");o.width=256,o.height=64;const r=o.getContext("2d"),a=256/(t*2);for(let u=0;u<t*2;u++)r.fillStyle=u%2===0?n:e,r.fillRect(u*a,0,Math.ceil(a),64);const c=r.createLinearGradient(0,0,0,64);c.addColorStop(0,"rgba(255,255,255,0.16)"),c.addColorStop(1,"rgba(0,0,0,0.12)"),r.fillStyle=c,r.fillRect(0,0,256,64);const l=new Ln(o);return l.wrapS=gn,l.wrapT=Ei,l.colorSpace=Bt,l}function Ww(){const n=document.createElement("canvas");n.width=16,n.height=128;const e=n.getContext("2d"),t=8,i=128/t;for(let o=0;o<t;o++)e.fillStyle=o%2===0?"#fa5252":"#ffffff",e.fillRect(0,o*i,16,i);const s=new Ln(n);return s.colorSpace=Bt,s}let Vr=null;function Cp(){if(Vr)return Vr;const n=128,e=document.createElement("canvas");e.width=n,e.height=n;const t=e.getContext("2d"),i=t.createRadialGradient(n/2,n/2,4,n/2,n/2,n/2);return i.addColorStop(0,"rgba(54, 34, 14, 0.72)"),i.addColorStop(.45,"rgba(66, 44, 18, 0.44)"),i.addColorStop(.78,"rgba(78, 52, 22, 0.14)"),i.addColorStop(1,"rgba(78, 52, 22, 0.0)"),t.fillStyle=i,t.fillRect(0,0,n,n),Vr=new Ln(e),Vr}function $w(n){const e=new xl(n);e.compileEquirectangularShader();const t=new ap,i=Ap(),s=new U(new Ye(20,16,12),new ht({map:i,side:on}));t.add(s);const o=new U(new Cn(18,16),new ht({color:16244136,side:Je}));o.rotation.x=-Math.PI/2,o.position.y=-4,t.add(o);const r=new U(new Ye(2.5,10,10),new ht({color:16775388}));r.position.set(10,12,-12),t.add(r);const a=e.fromScene(t,.04);return i.dispose(),s.geometry.dispose(),s.material.dispose(),o.geometry.dispose(),o.material.dispose(),r.geometry.dispose(),r.material.dispose(),e.dispose(),a.texture}function yc(n){const e=I.serve,t=Math.max(.01,e.tossMaxHeightLevel-e.tossMinHeightLevel),i=Math.max(0,Math.min(1,(n-e.tossMinHeightLevel)/t)),s=new Ze(16775643),o=new Ze(16758832),r=new Ze(16213767),a=new Ze(14682900),c=new Ze;if(i>=.95)return{hex:a.getHex(),emissiveHex:16716056,emissiveIntensity:.48,isMax:!0};if(i<.38)return c.lerpColors(s,o,i/.38),{hex:c.getHex(),emissiveHex:c.getHex(),emissiveIntensity:.05+i/.38*.08,isMax:!1};const l=(i-.38)/(.95-.38);return c.lerpColors(o,r,l),{hex:c.getHex(),emissiveHex:c.getHex(),emissiveIntensity:.13+l*.18,isMax:!1}}function Zw(){const t=document.createElement("canvas");t.width=512,t.height=256;const i=t.getContext("2d"),s=document.createElement("canvas");s.width=512,s.height=256;const o=s.getContext("2d");o.fillStyle="#dcdcdc",o.fillRect(0,0,512,256);const r=[{x0:0,x1:171,c1:"#ffe066",c2:"#f5b800"},{x0:171,x1:342,c1:"#228be6",c2:"#1864ab"},{x0:342,x1:512,c1:"#ffffff",c2:"#e9eef4"}];i.fillStyle="#ffffff",i.fillRect(0,0,512,256);const a=(d,h)=>d+Math.sin(h/256*Math.PI*2)*28;for(let d=0;d<r.length;d++){const h=r[d],f=i.createLinearGradient(h.x0,0,h.x1,256);f.addColorStop(0,h.c1),f.addColorStop(.55,h.c1),f.addColorStop(1,h.c2);for(const p of[-512,0,512]){i.beginPath();for(let y=0;y<=256;y+=8){const g=a(h.x0,y)+p;y===0?i.moveTo(g,y):i.lineTo(g,y)}for(let y=256;y>=0;y-=8)i.lineTo(a(h.x1,y)+p,y);i.closePath(),i.fillStyle=f,i.fill()}}const c=d=>{i.save(),i.strokeStyle="rgba(18, 34, 58, 0.58)",i.lineWidth=4.5,i.lineCap="round",d(i),i.stroke(),i.restore(),o.save(),o.strokeStyle="#303030",o.lineWidth=8,o.lineCap="round",d(o),o.stroke(),o.restore()};for(const d of[0,171,342,512])c(h=>{h.beginPath();for(let f=0;f<=256;f+=8){const p=a(d,f);f===0?h.moveTo(p,f):h.lineTo(p,f)}});for(const d of[.32,.68])c(h=>{h.beginPath();for(let f=0;f<=512;f+=8){const p=256*d+Math.sin(f/512*Math.PI*6)*14;f===0?h.moveTo(f,p):h.lineTo(f,p)}});o.fillStyle="rgba(195, 195, 195, 0.25)";for(let d=0;d<650;d++){const h=(Math.sin(d*19.1)*43758.5%1+1)%1,f=(Math.sin(d*73.7)*43758.5%1+1)%1;o.fillRect(h*512,f*256,2,2)}const l=new Ln(t);l.wrapS=gn,l.colorSpace=Bt,l.anisotropy=4;const u=new Ln(s);return u.wrapS=gn,u.anisotropy=4,{map:l,bumpMap:u}}class Xw{group=new $e;ballMesh;ballShadow;landingGroup=new $e;landingOuterRing;landingInnerDisc;landingBeacon;aimReticle;aimMainRing;aimInnerFill;setReticle;setPowerDisc;spikePreviewGroup;spikePreviewRing;spikePreviewDisc;trailMesh;trailPositions;trailMaxPoints=22;trailHistory=[];serveTossLine;serveTossLinePositions;serveTossMaxPoints=120;ballTexture;ballBumpTexture;constructor(){const e=I.ball.radius,t=Zw();this.ballTexture=t.map,this.ballBumpTexture=t.bumpMap,this.ballMesh=new U(new Ye(e,28,20),new we({map:this.ballTexture,bumpMap:this.ballBumpTexture,bumpScale:.016,roughness:.48,metalness:.02})),this.ballMesh.castShadow=!0,this.ballMesh.receiveShadow=!0,this.group.add(this.ballMesh),this.ballShadow=new U(new hn(e*3.9,e*3.9),new ht({map:Cp(),transparent:!0,opacity:.72,depthWrite:!1})),this.ballShadow.rotation.x=-Math.PI/2,this.ballShadow.position.y=.015,this.group.add(this.ballShadow),this.landingOuterRing=new U(new Bn(.52,.74,32),new ht({color:1226886,transparent:!0,opacity:.96,side:Je,depthWrite:!1})),this.landingOuterRing.rotation.x=-Math.PI/2,this.landingOuterRing.position.y=.03,this.landingInnerDisc=new U(new Cn(.5,24),new ht({color:1226886,transparent:!0,opacity:.42,side:Je,depthWrite:!1})),this.landingInnerDisc.rotation.x=-Math.PI/2,this.landingInnerDisc.position.y=.026,this.landingBeacon=new U(new st(.06,.24,1.5,12,1,!0),new ht({color:1226886,transparent:!0,opacity:.28,side:Je,depthWrite:!1})),this.landingBeacon.position.y=.76,this.landingGroup.add(this.landingOuterRing,this.landingInnerDisc,this.landingBeacon),this.group.add(this.landingGroup),this.aimReticle=new $e;const i=new U(new Bn(.36,.64,32),new ht({color:730437,transparent:!0,opacity:.78,side:Je,depthWrite:!1}));i.rotation.x=-Math.PI/2,i.position.y=.032,this.aimMainRing=new U(new Bn(.41,.58,32),new ht({color:55807,transparent:!0,opacity:.98,side:Je,depthWrite:!1})),this.aimMainRing.rotation.x=-Math.PI/2,this.aimMainRing.position.y=.036,this.aimInnerFill=new U(new Cn(.4,24),new ht({color:55807,transparent:!0,opacity:.34,side:Je,depthWrite:!1})),this.aimInnerFill.rotation.x=-Math.PI/2,this.aimInnerFill.position.y=.034;const s=new U(new Cn(.12,16),new ht({color:16777215,transparent:!0,opacity:.98,side:Je,depthWrite:!1}));s.rotation.x=-Math.PI/2,s.position.y=.039;const o=new ht({color:16777215,transparent:!0,opacity:.95,side:Je,depthWrite:!1});for(let f=0;f<4;f++){const p=f*Math.PI/2,y=new U(new hn(.08,.24),o);y.rotation.x=-Math.PI/2,y.rotation.z=p,y.position.set(Math.sin(p)*.68,.037,Math.cos(p)*.68),this.aimReticle.add(y)}this.aimReticle.add(i,this.aimMainRing,this.aimInnerFill,s),this.aimReticle.visible=!1,this.group.add(this.aimReticle),this.setReticle=new $e;const r=new U(new Bn(.38,.66,32),new ht({color:730437,transparent:!0,opacity:.78,side:Je,depthWrite:!1}));r.rotation.x=-Math.PI/2,r.position.y=.033;const a=new U(new Bn(.43,.6,32),new ht({color:55807,transparent:!0,opacity:.98,side:Je,depthWrite:!1}));a.rotation.x=-Math.PI/2,a.position.y=.037,this.setPowerDisc=new U(new Cn(.42,24),new ht({color:55807,transparent:!0,opacity:.44,side:Je,depthWrite:!1})),this.setPowerDisc.rotation.x=-Math.PI/2,this.setPowerDisc.position.y=.035;const c=new U(new Cn(.12,16),new ht({color:16777215,transparent:!0,opacity:.98,side:Je,depthWrite:!1}));c.rotation.x=-Math.PI/2,c.position.y=.04,this.setReticle.add(r,a,this.setPowerDisc,c),this.setReticle.visible=!1,this.group.add(this.setReticle),this.spikePreviewGroup=new $e;const l=new U(new Bn(.44,.78,32),new ht({color:730437,transparent:!0,opacity:.75,side:Je,depthWrite:!1}));l.rotation.x=-Math.PI/2,l.position.y=.035,this.spikePreviewRing=new U(new Bn(.49,.72,32),new ht({color:55807,transparent:!0,opacity:.98,side:Je,depthWrite:!1})),this.spikePreviewRing.rotation.x=-Math.PI/2,this.spikePreviewRing.position.y=.04,this.spikePreviewDisc=new U(new Cn(.47,24),new ht({color:55807,transparent:!0,opacity:.42,side:Je,depthWrite:!1})),this.spikePreviewDisc.rotation.x=-Math.PI/2,this.spikePreviewDisc.position.y=.037;const u=new U(new Cn(.13,14),new ht({color:16777215,transparent:!0,opacity:.96,side:Je,depthWrite:!1}));u.rotation.x=-Math.PI/2,u.position.y=.042,this.spikePreviewGroup.add(l,this.spikePreviewRing,this.spikePreviewDisc,u),this.spikePreviewGroup.visible=!1,this.group.add(this.spikePreviewGroup),this.trailPositions=new Float32Array(this.trailMaxPoints*3);const d=new At;d.setAttribute("position",new vn(this.trailPositions,3)),this.trailMesh=new Fo(d,new Ji({color:16769126,transparent:!0,opacity:.72})),this.trailMesh.frustumCulled=!1,this.group.add(this.trailMesh),this.serveTossLinePositions=new Float32Array(this.serveTossMaxPoints*3);const h=new At;h.setAttribute("position",new vn(this.serveTossLinePositions,3)),this.serveTossLine=new Fo(h,new Jx({color:16769126,dashSize:.28,gapSize:.16,transparent:!0,opacity:.92,depthWrite:!1})),this.serveTossLine.frustumCulled=!1,this.serveTossLine.visible=!1,this.group.add(this.serveTossLine)}sync(e,t,i,s){const o=e.ball;this.ballMesh.position.set(o.position.x,o.position.y,o.position.z);const r=e.postSpikeSlowMoTimer>0?t*I.touch.spike.postSpikeSlowMoTimeScale:t;this.ballMesh.rotation.x+=o.spin.x*r,this.ballMesh.rotation.y+=o.spin.y*r,this.ballMesh.rotation.z+=o.spin.z*r,this.ballShadow.position.set(o.position.x,.016,o.position.z);const a=Math.max(.38,1.08-o.position.y*.085);this.ballShadow.scale.set(a,a,1),this.ballShadow.material.opacity=Math.max(.16,.78-o.position.y*.09);const c=o.prediction,l=e.players.find(x=>x.id===i)??e.players[0],u=e.teamSides[l.team];if(o.inPlay&&c.willLand&&e.phase!=="point_scored"){this.landingGroup.visible=!0,this.landingGroup.position.set(c.landingPos.x,0,c.landingPos.z);let x=1226886;c.inBounds?c.landingSide!==u&&(x=16734815):x=16429061;const E=this.landingOuterRing.material,A=this.landingInnerDisc.material,S=this.landingBeacon.material;E.color.setHex(x),A.color.setHex(x),S.color.setHex(x),this.landingBeacon.visible=c.landingSide===u&&c.inBounds,S.opacity=.16+Math.max(0,Math.min(.28,(1.4-c.timeToLand)*.22));const M=Math.max(.15,Math.min(1,1-c.timeToLand/1.8));this.landingInnerDisc.scale.set(M,M,1);const R=1+Math.sin(e.elapsedSec*9)*.05;this.landingOuterRing.scale.set(R,R,1)}else this.landingGroup.visible=!1;const d=e.spikeCharge,h=e.incomingSpikeTarget,f=(e.phase==="serve_ready"||e.phase==="serve_toss")&&e.activeServerId===i,p=!!(d&&d.playerId===i),y=x=>{this.aimMainRing.material.color.setHex(x),this.aimInnerFill.material.color.setHex(x)},g=this.ballMesh.material;if(e.phase==="serve_ready"&&e.serveTossCharging||e.phase==="serve_toss"&&e.serveTossHeight>0){const x=yc(e.serveTossHeight);g.color.setHex(x.hex),g.emissive.setHex(x.emissiveHex),g.emissiveIntensity=x.emissiveIntensity}else g.color.setHex(16777215),g.emissive.setHex(0),g.emissiveIntensity=0;const _=!!(f&&e.phase==="serve_ready"&&!e.serveCharging&&s&&s.cursorWorldZ*u>=I.serve.tossMinZFromNet-1.2),b=f&&e.phase==="serve_ready"&&(e.serveTossCharging||_);if(b){const x=e.serveTossCharging?e.serveTossHeight:.42,{points:E}=Np(o.position,e.serveTossTarget,x),A=Math.min(E.length,this.serveTossMaxPoints);for(let R=0;R<A;R++)this.serveTossLinePositions[R*3]=E[R].x,this.serveTossLinePositions[R*3+1]=E[R].y,this.serveTossLinePositions[R*3+2]=E[R].z;this.serveTossLine.geometry.setDrawRange(0,A),this.serveTossLine.geometry.attributes.position.needsUpdate=!0,this.serveTossLine.computeLineDistances();const S=this.serveTossLine.material,M=yc(x);S.color.setHex(e.serveTossCharging?M.hex:55807),S.opacity=e.serveTossCharging?.95:.58,this.serveTossLine.visible=A>=2}else this.serveTossLine.visible=!1;if(f&&!b){this.aimReticle.visible=!0,this.aimReticle.position.set(e.serveAimTarget.x,0,e.serveAimTarget.z);const x=1+Math.sin(e.elapsedSec*6)*.06;this.aimReticle.scale.set(x,1,x);const E=Math.abs(e.serveAimTarget.x)<=I.court.halfWidth&&Math.abs(e.serveAimTarget.z)<=I.court.halfLength;y(E?55807:16726832)}else if(e.phase==="rally"&&!l.setCharging&&!p&&s){this.aimReticle.visible=!0,this.aimReticle.position.set(s.cursorWorldX,0,s.cursorWorldZ);const x=Math.abs(s.cursorWorldX)<=I.court.halfWidth&&Math.abs(s.cursorWorldZ)<=I.court.halfLength;y(x?55807:16726832);const E=.96+Math.sin(performance.now()*.01)*.04;this.aimReticle.scale.set(E,1,E)}else this.aimReticle.visible=!1;if(b){this.setReticle.visible=!0,this.setReticle.position.set(e.serveTossTarget.x,0,e.serveTossTarget.z);const x=e.serveTossCharging?e.serveTossHeight:.42,E=Math.max(.25,Math.min(1.05,x));this.setPowerDisc.scale.set(E,E,1);const A=yc(x);this.setPowerDisc.material.color.setHex(e.serveTossCharging?A.hex:55807)}else if(e.phase==="rally"&&l.setCharging){this.setReticle.visible=!0,this.setReticle.position.set(l.setAimTarget.x,0,l.setAimTarget.z);const x=Math.max(.2,Math.min(1.05,l.setCharge));this.setPowerDisc.scale.set(x,x,1),this.setPowerDisc.material.color.setHex(l.setCharge<.75?55807:16766011)}else this.setReticle.visible=!1;const v=I.touch.spike;if(d){const x=d.playerId===i;let E=d.predictedLanding,A=d.predictedInBounds;if(x&&s){const $={...Sn(),aimX:s.aimX,aimDepth:s.aimDepth},z=Ci(l,u),O=wi(z,u,$,d.grade,d.power,e.tick);E=O.predictedLanding,A=O.predictedInBounds}this.spikePreviewGroup.visible=!0,this.spikePreviewGroup.position.set(E.x,0,E.z);const S=d.hasGoldZone&&d.power>=v.spikeGoldZoneStart&&d.power<=v.spikeGoldZoneEnd;let M=55807;A?x&&S?M=16769126:x?d.power>.72&&(M=16749099):M=16731471:M=x?16726832:16429061;const R=this.spikePreviewRing.material,N=this.spikePreviewDisc.material;R.color.setHex(M),N.color.setHex(M),R.opacity=.98,N.opacity=.46;const k=.96+Math.sin(performance.now()*.018)*.1+d.power*.22;this.spikePreviewGroup.scale.set(k,1,k),this.landingGroup.visible=!0,this.landingGroup.position.set(E.x,0,E.z),this.landingOuterRing.visible=!1,this.landingInnerDisc.visible=!1,this.landingBeacon.visible=A;const V=this.landingBeacon.material;V.color.setHex(M),V.opacity=.36}else if(h&&h.team!==l.team){this.spikePreviewGroup.visible=!0,this.spikePreviewGroup.position.set(h.landingPos.x,0,h.landingPos.z);const x=h.inBounds?16731471:16429061,E=this.spikePreviewRing.material,A=this.spikePreviewDisc.material;E.color.setHex(x),A.color.setHex(x),E.opacity=.96,A.opacity=.4;const S=.95+Math.sin(performance.now()*.02)*.12;this.spikePreviewGroup.scale.set(S,1,S),this.landingOuterRing.visible=!0,this.landingInnerDisc.visible=!0}else this.spikePreviewGroup.visible=!1,this.landingOuterRing.visible=!0,this.landingInnerDisc.visible=!0;const w=Math.hypot(o.velocity.x,o.velocity.y,o.velocity.z);if(o.inPlay&&w>11.5){this.trailHistory.unshift(new L(o.position.x,o.position.y,o.position.z)),this.trailHistory.length>this.trailMaxPoints&&this.trailHistory.pop();for(let E=0;E<this.trailMaxPoints;E++){const A=this.trailHistory[Math.min(E,this.trailHistory.length-1)];this.trailPositions[E*3]=A.x,this.trailPositions[E*3+1]=A.y,this.trailPositions[E*3+2]=A.z}this.trailMesh.geometry.attributes.position.needsUpdate=!0,this.trailMesh.visible=!0,this.trailMesh.material.color.setHex(o.lastTouchType==="spike"||o.lastTouchType==="serve_jump"?16739179:16769126)}else this.trailHistory=[],this.trailMesh.visible=!1}dispose(){this.ballTexture.dispose(),this.ballBumpTexture.dispose()}}function qw(){return new fi({uniforms:{uTime:{value:0},uSunDir:{value:new L(.45,.56,-.69).normalize()},uShallowColor:{value:new Ze("#38e2dc")},uMidColor:{value:new Ze("#139cd9")},uDeepColor:{value:new Ze("#0c5aa6")},uFoamColor:{value:new Ze("#f4feff")},uHorizonColor:{value:new Ze("#b8f0fb")}},vertexShader:`
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // uv.y = 0 at far horizon, uv.y = 1 at beach shoreline (PlaneGeometry rotated -PI/2 around X)
        float shoreMask = smoothstep(1.0, 0.84, uv.y);
        float w1 = sin(pos.x * 0.17 + uTime * 1.45) * 0.14;
        float w2 = cos(pos.y * 0.24 - uTime * 1.85 + pos.x * 0.08) * 0.11;
        float w3 = sin((pos.x - pos.y) * 0.36 + uTime * 2.2) * 0.045;
        float h = (w1 + w2 + w3) * shoreMask;
        pos.z += h;
        vWaveH = h;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,fragmentShader:`
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uHorizonColor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        // Distance from shoreline: 0 at beach edge (vUv.y = 1), 1 at far horizon (vUv.y = 0)
        float distShore = 1.0 - vUv.y;

        // Multi-band cartoon depth gradient
        vec3 col = mix(uShallowColor, uMidColor, smoothstep(0.02, 0.24, distShore));
        col = mix(col, uDeepColor, smoothstep(0.24, 0.72, distShore));

        // Subtle stylized caustic / water shimmer cells (cartoon feel, not noisy)
        float p1 = sin(vWorldPos.x * 0.55 + uTime * 1.15) * cos(vWorldPos.z * 0.52 - uTime * 0.95);
        float p2 = sin(vWorldPos.x * 0.92 - uTime * 1.35 + vWorldPos.z * 0.45);
        float shimmer = smoothstep(0.58, 0.94, p1 * 0.6 + p2 * 0.45);
        col += vec3(0.14, 0.22, 0.24) * shimmer * (1.0 - distShore * 0.55);

        // Soft cartoon wave normal for sun reflection & specular highlights
        float nx = cos(vWorldPos.x * 0.32 + uTime * 1.4) * 0.14 + cos(vWorldPos.x * 0.7 - uTime * 1.8) * 0.05;
        float nz = sin(vWorldPos.z * 0.36 - uTime * 1.6) * 0.14 + sin(vWorldPos.z * 0.75 + uTime * 1.5) * 0.05;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 42.0);
        float softSpec = smoothstep(0.18, 0.62, spec);
        col = mix(col, vec3(1.0, 0.98, 0.88), softSpec * 0.52);

        // Crisp stylized wave-crest foam lines
        float crest = smoothstep(0.15, 0.24, vWaveH) * (1.0 - smoothstep(0.55, 0.9, distShore));
        col = mix(col, uFoamColor, crest * 0.35);

        // Dual animated shoreline surf foam waves lapping gently on the beach
        float curve = sin(vWorldPos.x * 0.11 + uTime * 0.55) * 0.012 + cos(vWorldPos.x * 0.26 - uTime * 0.8) * 0.006;
        float lap1 = 0.018 + sin(uTime * 1.55 + vWorldPos.x * 0.06) * 0.011 + curve;
        float foamEdge1 = 1.0 - smoothstep(lap1 - 0.012, lap1 + 0.012, distShore);

        float lap2 = 0.055 + sin(uTime * 1.55 - 1.4 + vWorldPos.x * 0.08) * 0.012 + curve;
        float foamLine2 = smoothstep(lap2 - 0.009, lap2, distShore) * (1.0 - smoothstep(lap2, lap2 + 0.012, distShore));

        float foamMask = clamp(foamEdge1 * 0.9 + foamLine2 * 0.58, 0.0, 1.0);
        col = mix(col, uFoamColor, foamMask);

        // Soft horizon atmospheric blend into sky mist
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col = mix(col, uHorizonColor, clamp(smoothstep(0.68, 1.0, distShore) * 0.78 + fresnel * 0.16, 0.0, 0.85));

        // Soft alpha feather right at the sand edge so water meets wet sand smoothly
        float alpha = smoothstep(0.0, 0.014, distShore);
        gl_FragColor = vec4(col, alpha);
      }
    `,transparent:!0,depthWrite:!0})}function jw(n,e,t,i,s,o,r,a){const c=new $e,l=7;let u=0,d=0,h=0;const f=n/l;for(let g=0;g<l;g++){const m=g/l,_=.28-m*.13,b=.24-m*.12,v=new U(new st(b,_,f*1.08,9),i);if(u+=e*m*.34,h+=t*m*.34,v.position.set(u,d+f*.5,h),v.rotation.z=-e*.14*(m+.28),v.rotation.x=t*.14*(m+.28),v.castShadow=!0,v.receiveShadow=!0,c.add(v),g>0){const w=new U(new li(_*.96,.025,6,12),s);w.rotation.x=Math.PI/2,w.position.set(u,d+.03,h),c.add(w)}d+=f*.96}for(let g=0;g<4;g++){const m=g/4*Math.PI*2+.3,_=new U(new Ye(.16,10,8),a);_.scale.set(.92,1.12,.92),_.position.set(u+Math.cos(m)*.22,d-.12,h+Math.sin(m)*.22),_.castShadow=!0,c.add(_)}const p=new $e;p.position.set(u,d+.06,h),p.name="crown";const y=8;for(let g=0;g<y;g++){const m=g/y*Math.PI*2+g%2*.12,_=new $e;_.rotation.y=m;const b=g%2===0?o:r,v=new U(new Ut(.24,1.1,4,8),b);v.scale.set(1,1,.18),v.rotation.z=-Math.PI*.32,v.position.set(.75,.38,0),v.castShadow=!0,_.add(v);const w=new U(new Ut(.27,1.15,4,8),b);w.scale.set(1,1,.16),w.rotation.z=-Math.PI*.54,w.position.set(1.78,.34,0),w.castShadow=!0,_.add(w);const x=new U(new is(.25,1.25,6),b);x.scale.set(1,1,.16),x.rotation.z=-Math.PI*.72,x.position.set(2.72,-.14,0),x.castShadow=!0,_.add(x),p.add(_)}return c.add(p),c}function ld(n,e,t,i){const s=new $e,o=new U(new st(.048,.058,2.7,10),t);o.position.y=1.35,o.castShadow=!0,s.add(o);const r=ta(n,e,4);i.push(r);const a=new we({map:r,roughness:.62,side:Je}),c=new U(new Ye(1.72,16,10,0,Math.PI*2,0,Math.PI*.36),a);c.position.y=1.88,c.castShadow=!0,c.receiveShadow=!0,s.add(c);const l=new U(new st(1.56,1.6,.16,16,1,!0),a);l.position.y=2.52,s.add(l);const u=new U(new Ye(.08,10,8),t);return u.position.y=3.63,s.add(u),s}function ud(n,e){const t=new $e,i=new we({color:n,roughness:.72});for(const a of[-1,1]){const c=new U(new it(.055,.055,1.65),e);c.position.set(a*.34,.28,0),c.castShadow=!0,t.add(c);const l=new U(new it(.055,.055,.8),e);l.position.set(a*.34,.56,-.78),l.rotation.x=.68,l.castShadow=!0,t.add(l);for(const u of[-.55,.55]){const d=new U(new it(.05,.3,.05),e);d.position.set(a*.34,.14,u),t.add(d)}}const s=new U(new it(.64,.06,1.48),i);s.position.set(0,.31,.05),s.castShadow=!0,t.add(s);const o=new U(new it(.64,.06,.74),i);o.position.set(0,.56,-.76),o.rotation.x=.68,o.castShadow=!0,t.add(o);const r=new U(new Ut(.07,.38,6,10),new we({color:16777215,roughness:.78}));return r.rotation.z=Math.PI/2,r.position.set(0,.76,-.96),t.add(r),t}function hd(n,e){const t=new $e,i=new U(new Ut(.28,1.65,8,16),new we({color:n,roughness:.34,metalness:.05}));i.scale.set(1,1,.16),i.position.y=1.05,i.castShadow=!0,t.add(i);const s=new U(new it(.11,1.85,.105),new we({color:e,roughness:.36}));return s.position.y=1.05,t.add(s),t}function Yw(n,e){const t=new $e;for(const r of[-1,1])for(const a of[-1,1]){const c=new U(new st(.036,.044,1.68,8),n);c.position.set(r*.34,.82,a*.32),c.rotation.z=r*.07,c.rotation.x=-a*.07,c.castShadow=!0,t.add(c)}for(let r=0;r<3;r++){const a=new U(new it(.68,.05,.08),n);a.position.set(0,.35+r*.42,.34-r*.03),t.add(a)}const i=new U(new it(.76,.08,.72),n);i.position.set(0,1.64,0),i.castShadow=!0,t.add(i);const s=new U(new it(.56,.08,.5),e);s.position.set(0,1.72,-.04),s.castShadow=!0,t.add(s);const o=new U(new it(.56,.44,.07),e);return o.position.set(0,1.98,-.26),o.castShadow=!0,t.add(o),t}function Jw(n,e){const t=new fx,i=new $e,s=new U(new it(3.6,1.15,1.7),n);s.position.y=.58,s.castShadow=!0,s.receiveShadow=!0,i.add(s);const o=new U(new it(3.9,.12,2),new we({color:16774102,roughness:.55}));o.position.y=1.2,o.castShadow=!0,i.add(o);for(const h of[-1.62,1.62])for(const f of[-.72,.72]){const p=new U(new st(.08,.09,2.85,8),n);p.position.set(h,1.42,f),p.castShadow=!0,i.add(p)}const r=new we({map:e,roughness:.65}),a=new U(new is(3.15,1.15,4),r);a.rotation.y=Math.PI/4,a.scale.set(1.15,1,.75),a.position.y=3.35,a.castShadow=!0,i.add(a);const c=[16739179,16766011,2148759];for(let h=0;h<3;h++){const f=new U(new st(.075,.055,.18,8),new we({color:c[h],roughness:.45}));f.position.set(-.8+h*.8,1.35,.55),i.add(f)}const l=new $e,u=new U(new it(3.6,2.6,1.8),n);u.position.y=1.3,l.add(u);const d=new U(new is(3.15,1.15,4),r);return d.rotation.y=Math.PI/4,d.scale.set(1.15,1,.75),d.position.y=3.2,l.add(d),t.addLevel(i,0),t.addLevel(l,42),t}function Kw(){const n=new $e,e=new U(new it(1.15,.45,2.8),new we({color:16777215,roughness:.45}));e.position.y=.18,n.add(e);const t=new U(new it(1.18,.14,2.82),new we({color:16739179,roughness:.45}));t.position.y=.28,n.add(t);const i=new U(new st(.045,.055,3.2,8),new we({color:9263932,roughness:.75}));i.position.set(0,1.75,.1),n.add(i);const s=new jo;s.moveTo(0,0),s.lineTo(0,2.55),s.quadraticCurveTo(.85,1.35,1.45,.1),s.closePath();const o=new iu(s,8),r=new U(o,new we({color:16775643,roughness:.65,side:Je}));return r.rotation.y=Math.PI/2,r.position.set(.05,.62,.05),n.add(r),n}function dd(n,e){const t=new $e,i=new U(new st(n*.72,n,e*.35,14),new we({color:15912849,roughness:.92}));i.position.y=e*.12,t.add(i);const s=new U(new Ye(n*.74,14,10,0,Math.PI*2,0,Math.PI*.52),new we({color:3650125,roughness:.85}));return s.scale.set(1,e/(n*.72),.92),s.position.y=e*.22,t.add(s),t}const Qw={id:"sunny-beach",name:"Praia do Sol",build(n){const e=new $e,{court:t}=I,i=[],s=[],o=[],r=[],a=[],c=Ap();i.push(c);const l=new U(new Ye(155,28,18),new ht({map:c,side:on,depthWrite:!1}));e.add(l);const u=new L(44,44,-74),d=new U(new Ye(6.2,18,14),new ht({color:16775382}));d.position.copy(u),e.add(d);const h=new U(new Cn(14.5,24),new ht({color:16771230,transparent:!0,opacity:.28,depthWrite:!1}));h.position.copy(u),h.lookAt(0,6,0),e.add(h);const f=new we({color:16777215,roughness:.92,emissive:16774624,emissiveIntensity:.14}),p=new Ye(1,14,10);for(let Y=0;Y<10;Y++){const ce=new $e,Ne=4+Y%2;for(let de=0;de<Ne;de++){const Ue=new U(p,f),Be=de===1||de===2,De=Be?2.8+de%2*.5:1.95;Ue.scale.set(De*1.25,De*.72,De*.9),Ue.position.set((de-(Ne-1)*.5)*2.35,Be?.65:0,de%2*.65),ce.add(Ue)}const ze=22+Y%3*4.5;ce.position.set(-72+Y*16.5,ze,-52-Y%4*14),e.add(ce),r.push({mesh:ce,speed:.35+Y%3*.16,baseY:ze,phase:Y*1.1})}const y=Hw();i.push(y.map,y.bumpMap);const g=new U(new hn(180,120),new we({map:y.map,bumpMap:y.bumpMap,bumpScale:.055,color:16243881,roughness:.92,metalness:0}));g.rotation.x=-Math.PI/2,g.position.set(0,-.025,22),g.receiveShadow=!0,e.add(g);const m=new U(new hn(t.halfWidth*2+5.8,t.halfLength*2+6.4),new we({map:y.map,bumpMap:y.bumpMap,bumpScale:.032,color:16573622,roughness:.9}));m.rotation.x=-Math.PI/2,m.position.y=-.008,m.receiveShadow=!0,e.add(m);const _=new U(new hn(t.halfWidth*2,t.halfLength*2),new we({map:y.map,bumpMap:y.bumpMap,bumpScale:.024,color:16772034,roughness:.88}));_.rotation.x=-Math.PI/2,_.position.y=.002,_.receiveShadow=!0,e.add(_);const b=new we({map:y.map,color:16044953,roughness:.94}),v=[[21,-8,12,1.1,8],[23,14,14,1.3,10],[-24,-10,11,1,9],[-23,16,13,1.25,11],[0,26,22,1.15,9]];for(const[Y,ce,Ne,ze,de]of v){const Ue=new U(new Ye(1,16,10,0,Math.PI*2,0,Math.PI*.5),b);Ue.scale.set(Ne,ze,de),Ue.position.set(Y,-.06,ce),Ue.receiveShadow=!0,e.add(Ue)}const w=new U(new hn(220,7.2),new we({map:y.map,color:13870443,roughness:.36,metalness:.04}));w.rotation.x=-Math.PI/2,w.position.set(0,-.015,-21.2),w.receiveShadow=!0,e.add(w);const x=qw(),E=new U(new hn(280,125,96,40),x);E.rotation.x=-Math.PI/2,E.position.set(0,-.03,-83.2),e.add(E);const A=dd(11,5.2);A.position.set(-46,-.1,-78),e.add(A);const S=dd(14,6.6);S.position.set(54,-.1,-92),e.add(S);const M=Kw();M.position.set(-18,-.04,-46),M.rotation.y=Math.PI*.45,e.add(M),a.push({mesh:M,baseY:-.04,phase:.5,drift:.55});const R=new Ye(.32,12,10),N=[16739179,16766011,16739179,16766011];for(let Y=0;Y<4;Y++){const ce=new U(R,new we({color:N[Y],roughness:.38}));ce.position.set(-22+Y*15,.05,-29-Y%2*3.5),e.add(ce),a.push({mesh:ce,baseY:.05,phase:Y*1.4})}const k=new we({color:1598635,roughness:.55}),V=new we({color:15201791,roughness:.5}),$=new we({color:16565273,roughness:.42}),z=.12,O=.016,W=(Y,ce,Ne,ze)=>{const de=new U(new it(Y,O,ce),k);de.position.set(Ne,O*.5+.002,ze),de.receiveShadow=!0,e.add(de)};W(z,t.halfLength*2+z,-4.5,0),W(z,t.halfLength*2+z,t.halfWidth,0),W(t.halfWidth*2+z,z,0,-9),W(t.halfWidth*2+z,z,0,t.halfLength);for(const Y of[-1,1])for(const ce of[-1,1]){const Ne=new U(new st(.11,.12,.03,10),$);Ne.position.set(Y*t.halfWidth,.016,ce*t.halfLength),e.add(Ne)}const le=new ht({color:1598635,transparent:!0,opacity:.34}),ae=(Y,ce,Ne,ze,de=le)=>{const Ue=new U(new hn(Y,ce),de);Ue.rotation.x=-Math.PI/2,Ue.position.set(Ne,.011,ze),e.add(Ue)};ae(t.halfWidth*2,.07,0,0),ae(t.halfWidth*2,.05,0,t.attackZoneZ),ae(t.halfWidth*2,.05,0,-3.3);const ge=new ht({color:1598635,transparent:!0,opacity:.24}),Fe=(t.halfWidth+t.serveZoneExtraX)*2,je=t.serveLineZ+t.serveZoneDepth;ae(Fe,.05,0,je,ge),ae(Fe,.05,0,-je,ge);const ee=(t.halfWidth+t.postOffset)*2,ue=t.netHeight-t.netBottomHeight,Ee=Gw();i.push(Ee);const ve=new hn(ee,ue,28,6),Ie=ve.attributes.position,nt=new Float32Array(Ie.count);for(let Y=0;Y<Ie.count;Y++)nt[Y]=Ie.getZ(Y);const He=new U(ve,new we({map:Ee,transparent:!0,opacity:.94,side:Je,roughness:.72}));He.position.set(0,t.netBottomHeight+ue*.5,0),e.add(He);const rt=new U(new it(ee,.11,.068),new we({color:16777215,roughness:.42}));rt.position.set(0,t.netHeight,0),rt.castShadow=!0,e.add(rt);const mt=new U(new it(ee,.075,.052),new we({color:1867478,roughness:.48}));mt.position.set(0,t.netBottomHeight,0),e.add(mt);for(const Y of[-1,1]){const ce=new U(new it(.08,ue+.08,.075),V);ce.position.set(Y*t.halfWidth,t.netBottomHeight+ue*.5,0),e.add(ce)}const at=new we({color:16565273,roughness:.34,metalness:.32}),D=new we({color:1598635,roughness:.62}),Tt=new we({color:4804695,roughness:.4,metalness:.6}),se=Ww();i.push(se);const re=new we({map:se,roughness:.42}),Q=t.halfWidth+t.postOffset;for(const Y of[-1,1]){const ce=new U(new st(.075,.085,t.netHeight+.32,14),at);ce.position.set(Y*Q,(t.netHeight+.32)*.5,0),ce.castShadow=!0,e.add(ce);const Ne=new U(new Ye(.085,10,8),D);Ne.position.set(Y*Q,t.netHeight+.32,0),e.add(Ne);const ze=new U(new st(.22,.26,.08,12),Tt);ze.position.set(Y*Q,.04,0),e.add(ze);const de=new U(new st(.125,.125,1.55,14),D);de.position.set(Y*Q,.82,0),de.castShadow=!0,e.add(de);for(const wt of[.22,.82,1.42]){const Qe=new U(new li(.127,.012,6,16),$);Qe.rotation.x=Math.PI/2,Qe.position.set(Y*Q,wt,0),e.add(Qe)}const Ue=new st(.012,.012,2.75,6),Be=new U(Ue,Tt);Be.position.set(Y*(Q+.72),1.2,0),Be.rotation.z=Y*.52,e.add(Be);const De=new U(new st(.02,.02,.86,8),re);De.position.set(Y*t.halfWidth,t.netHeight+.43,0),e.add(De)}const ye=Vw("#d79d61","#9e6232"),ne=ta("#1c7ed6","#ffffff",6);i.push(ye,ne);const P=new we({map:ye,roughness:.78}),T=new we({color:1667522,roughness:.48,metalness:.2}),F=new we({color:15330543,roughness:.42,metalness:.25}),J=new we({map:ne,roughness:.62,side:Je}),te=Yw(P,T);te.position.set(Q+.95,0,0),te.rotation.y=-Math.PI/2,e.add(te);const j=new $e;j.position.set(-12.6,0,0);const Re=new U(new it(4.4,.14,15.6),P);Re.position.set(-1.35,.07,0),Re.receiveShadow=!0,j.add(Re);const me=[new we({color:2264038,roughness:.52}),new we({color:16565273,roughness:.52}),new we({color:1226886,roughness:.52})],Ae=new it(.54,.09,.68),ct=new it(.08,.34,.68),fe=[16739179,16766011,5361510,3382e3,15754645,16749099,2148759,16777215].map(Y=>new we({color:Y,roughness:.66})),Pe=[1844545,2829634,3422784,1598635,6044193].map(Y=>new we({color:Y,roughness:.74})),Ge=[16173730,14986624,12681557,16636864,9393964].map(Y=>new we({color:Y,roughness:.6})),Ve=[2300436,5518623,13934650,1710626,9191971].map(Y=>new we({color:Y,roughness:.8})),Ce=[14692657,1667522,16565273,829048,16213767].map(Y=>new we({color:Y,roughness:.6})),lt=new we({color:1119516,roughness:.22,metalness:.45}),qe=new we({color:16316922,roughness:.65}),bt=new we({color:1316639,roughness:.25}),B=new st(.145,.16,.16,10),Se=new st(.18,.142,.42,12),K=new Ut(.09,.22,4,8),oe=new st(.052,.064,.1,8),Te=new Ye(.14,14,10),xe=new Ye(.148,12,8,0,Math.PI*2,0,Math.PI*.44),Xe=new it(.18,.022,.12),Ct=new it(.17,.044,.04),Xt=new Ye(.015,6,6),dt=new Ut(.043,.34,4,8),_n=new Ut(.06,.26,4,8),Dn=new Ut(.048,.28,4,8),Yo=new Ut(.038,.1,4,6),Jo=new is(.046,.16,6);for(let Y=0;Y<3;Y++){const ce=-Y*1.18,Ne=.55+Y*.68,ze=new U(new it(1.18,.2,15),P);ze.position.set(ce,Ne,0),ze.castShadow=!0,ze.receiveShadow=!0,j.add(ze);const de=new U(new it(.18,Ne,14.8),T);de.position.set(ce+.5,Ne*.5,0),j.add(de);const Ue=me[Y%me.length];for(let Be=-6;Be<=6;Be++){if(Be===0)continue;const De=Be*1.08,wt=new U(Ae,Ue);wt.position.set(ce+.1,Ne+.14,De),wt.castShadow=!0,j.add(wt);const Qe=new U(ct,Ue);if(Qe.position.set(ce-.18,Ne+.32,De),Qe.castShadow=!0,j.add(Qe),(Math.abs(Be)+Y)%4===0)continue;const Et=Math.abs(Be*7+Y*13+5),Pt=new $e,qt=fe[Et%fe.length],pi=Pe[(Et+2)%Pe.length],yt=Ge[(Et+1)%Ge.length],rn=Ve[(Et+3)%Ve.length],Qt=new U(B,pi);Qt.scale.set(1.1,1,.82),Qt.position.set(0,.08,0),Pt.add(Qt);for(const en of[-1,1]){const fn=new U(_n,pi);fn.rotation.x=Math.PI/2-.1,fn.position.set(en*.1,.08,.2),Pt.add(fn);const Oi=new U(Dn,yt);Oi.position.set(en*.1,-.13,.34),Oi.rotation.x=.08,Pt.add(Oi);const Ca=new U(Yo,qe);Ca.rotation.x=Math.PI/2,Ca.position.set(en*.1,-.32,.39),Pt.add(Ca)}const Ht=new U(Se,qt);Ht.scale.set(1.12,1,.74),Ht.position.set(0,.35,-.02),Ht.castShadow=!0,Pt.add(Ht);const Wt=new U(K,qt);Wt.rotation.z=Math.PI/2,Wt.scale.set(1,1,.82),Wt.position.set(0,.52,-.02),Pt.add(Wt);const hs=new U(oe,yt);hs.position.set(0,.6,-.01),Pt.add(hs);const jt=new $e;jt.position.set(0,.72,0);const Aa=new U(Te,yt);if(Aa.scale.set(.92,1.08,.98),Aa.castShadow=!0,jt.add(Aa),Et%4===0){const en=Ce[Et%Ce.length],fn=new U(xe,en);fn.position.set(0,.015,-.012),fn.rotation.x=-.22,jt.add(fn);const Oi=new U(Xe,en);Oi.position.set(0,.068,.14),Oi.rotation.x=.08,jt.add(Oi)}else{const en=new U(xe,rn);if(en.scale.set(.95,1.06,1),en.position.set(0,.015,-.012),en.rotation.x=-.24,jt.add(en),Et%3===1){const fn=new U(Jo,rn);fn.rotation.x=-Math.PI*.72,fn.position.set(0,-.02,-.18),jt.add(fn)}}if(Et%2===0){const en=new U(Ct,lt);en.position.set(0,.015,.132),jt.add(en)}else for(const en of[-1,1]){const fn=new U(Xt,bt);fn.position.set(en*.044,.016,.132),jt.add(fn)}Pt.add(jt);const nr=new $e;nr.position.set(-.23,.51,-.01);const ou=new U(dt,yt);ou.position.y=-.17,nr.add(ou),Pt.add(nr);const ir=new $e;ir.position.set(.23,.51,-.01);const ru=new U(dt,yt);ru.position.y=-.17,ir.add(ru),Pt.add(ir);const Pp=.93+Et%5*.035;Pt.scale.setScalar(Pp);const au=Ne+.19;Pt.position.set(ce+.16,au,De),Pt.rotation.y=Math.PI/2+(Et%5-2)*.06,j.add(Pt),s.push({mesh:Pt,leftArm:nr,rightArm:ir,head:jt,baseY:au,phase:Be*.85+Y*1.7})}}for(const Y of[-7.55,7.55]){const ce=new U(new st(.045,.045,3,8),F);ce.position.set(-2.9,1.5,Y),j.add(ce);const Ne=new U(new st(.045,.045,1.45,8),F);Ne.position.set(.52,.72,Y),j.add(Ne);const ze=new U(new st(.035,.035,3.8,8),F);ze.position.set(-1.18,2.15,Y),ze.rotation.z=1.15,j.add(ze)}for(const Y of[-6.8,-2.2,2.2,6.8]){const ce=new U(new st(.08,.09,4.65,10),T);ce.position.set(-3,2.32,Y),ce.castShadow=!0,j.add(ce)}const wn=new U(new it(4.6,.12,15.6),J);wn.position.set(-1.45,4.65,0),wn.rotation.z=-.14,wn.castShadow=!0,j.add(wn);const rs=new U(new it(.1,.34,15.6),new we({color:16565273,roughness:.5}));rs.position.set(.82,4.2,0),j.add(rs),e.add(j);const Ko=new we({color:10183745,roughness:.88}),Qo=new we({color:7751723,roughness:.92}),as=new we({color:3120708,roughness:.66,side:Je}),er=new we({color:4243543,roughness:.66,side:Je}),cs=new we({color:6044193,roughness:.78}),tr=[[11.8,-13.5,7.4,-.5,.4],[14.2,-4.5,6.6,-.7,-.2],[12.5,11.4,7.8,-.4,-.5],[-10.8,-15,7.1,.6,.3],[-16.2,11.8,7.6,.5,-.4],[5,-17.8,6.3,.2,.6],[-4.6,-18.4,6.8,-.3,.5],[17.5,4.2,6.9,-.5,.2]];for(const[Y,ce,Ne,ze,de]of tr){const Ue=jw(Ne,ze,de,Ko,Qo,as,er,cs);Ue.position.set(Y,0,ce),e.add(Ue);const Be=Ue.getObjectByName("crown");Be&&o.push(Be)}const ls=ld("#ff6b6b","#ffffff",P,i);ls.position.set(10.8,0,3),ls.rotation.z=.07,e.add(ls);const eo=ud(2275535,P);eo.position.set(11.3,0,1.5),eo.rotation.y=-Math.PI*.42,e.add(eo);const to=ld("#22b8cf","#ffd43b",P,i);to.position.set(11,0,-5.2),to.rotation.z=-.06,e.add(to);const no=ud(16749099,P);no.position.set(11.6,0,-6.7),no.rotation.y=-Math.PI*.58,e.add(no);const io=hd(2275535,16769126);io.position.set(9.6,-.15,-15.2),io.rotation.set(.14,-.4,.12),e.add(io);const so=hd(16739179,16777215);so.position.set(10.35,-.18,-14.8),so.rotation.set(-.08,-.75,-.16),e.add(so);const us=new $e,C=new U(new it(.66,.44,.42),new we({color:14692657,roughness:.45}));C.position.y=.22,C.castShadow=!0;const H=new U(new it(.7,.1,.46),new we({color:16777215,roughness:.42}));H.position.y=.46,us.add(C,H),us.position.set(10.2,0,4.15),us.rotation.y=.35,e.add(us);const X=ta("#ff922b","#fff4e6",5);i.push(X);const q=Jw(P,X);q.position.set(15.6,0,-10.8),q.rotation.y=-Math.PI*.34,e.add(q);const G=ta("#0b7285","#15aabf",8);i.push(G);const pe=new we({map:G,roughness:.65}),_e=new U(new it(20,.68,.16),pe);_e.position.set(0,.36,-17.6),_e.castShadow=!0,_e.receiveShadow=!0,e.add(_e);for(let Y=-10;Y<=10;Y+=4){const ce=new U(new st(.055,.06,.82,8),P);ce.position.set(Y,.41,-17.6),e.add(ce)}n.add(e);let Me=0,Le=0,We=0;return{group:e,triggerNetRipple(Y,ce=1){Le=Math.max(-4.5,Math.min(t.halfWidth,Y)),Me=Math.min(.28,Math.max(Me,.14*ce)),We=0},update(Y,ce){x.uniforms.uTime.value=Y;for(let de=0;de<o.length;de++)o[de].rotation.z=Math.sin(Y*1.35+de)*.055,o[de].rotation.x=Math.cos(Y*1.05+de*.7)*.035;for(const de of r)de.mesh.position.x+=de.speed*.016,de.mesh.position.y=de.baseY+Math.sin(Y*.4+de.phase)*.35,de.mesh.position.x>84&&(de.mesh.position.x=-84);for(const de of a)de.mesh.position.y=de.baseY+Math.sin(Y*1.7+de.phase)*.12,de.mesh.rotation.z=Math.sin(Y*1.4+de.phase)*.06,de.mesh.rotation.x=Math.cos(Y*1.2+de.phase)*.04,de.drift&&(de.mesh.position.x+=de.drift*.016,de.mesh.position.x>46&&(de.mesh.position.x=-46));if(Me>.002){We+=.016,Me*=.92;const de=ee*.5;for(let Ue=0;Ue<Ie.count;Ue++){const Be=Ie.getX(Ue),De=Ie.getY(Ue),wt=Math.max(0,1-Math.abs(Be)/Math.max(.1,de)),Qe=Math.max(.15,1-Math.abs(De)/Math.max(.1,ue*.55)),Et=Math.abs(Be-Le),Pt=Math.exp(-Et*.45)*wt*Qe,qt=Math.sin(We*28-Et*2.4)*Me*Pt;Ie.setZ(Ue,nt[Ue]+qt)}Ie.needsUpdate=!0,rt.position.z=Math.sin(We*28)*Me*.25}else if(Math.abs(rt.position.z)>5e-4){rt.position.z=0;for(let de=0;de<Ie.count;de++)Ie.setZ(de,nt[de]);Ie.needsUpdate=!0}const Ne=.018+ce*.17,ze=2.3+ce*8.2;for(const de of s){const Ue=Math.sin(Y*ze+de.phase);if(de.mesh.position.y=de.baseY+Math.abs(Ue)*Ne,de.head.rotation.y=Math.sin(Y*.9+de.phase)*.22,ce>.06){const Be=-2.45*Math.min(1,ce*1.6);de.leftArm.rotation.x=Be+Ue*.35,de.rightArm.rotation.x=Be-Ue*.35,de.leftArm.rotation.z=-.25-ce*.22,de.rightArm.rotation.z=.25+ce*.22}else de.leftArm.rotation.x=-.58+Ue*.05,de.rightArm.rotation.x=-.58-Ue*.05,de.leftArm.rotation.z=-.14,de.rightArm.rotation.z=.14}},dispose(){n.remove(e);for(const Y of i)Y.dispose();x.dispose()}}}};class eE{group=new $e;trajLine;trajPositions=new Float32Array(600);reachRings=new Map;blockBoxes=new Map;aiMarkers=new Map;authGhost;showGhost=!0;constructor(){this.group.visible=!1;const e=new At;e.setAttribute("position",new vn(this.trajPositions,3)),this.trajLine=new Fo(e,new Ji({color:65535})),this.trajLine.frustumCulled=!1,this.group.add(this.trajLine);const t=new Lh(new st(I.player.radius,I.player.radius,I.player.height,12));this.authGhost=new Ph(t,new Ji({color:16711935})),this.authGhost.visible=!1,this.group.add(this.authGhost)}setShowGhost(e){this.showGhost=e}isShowGhost(){return this.showGhost}setVisible(e){this.group.visible=e}isVisible(){return this.group.visible}sync(e,t){if(!this.group.visible)return;this.showGhost&&t?(this.authGhost.visible=!0,this.authGhost.position.set(t.x,t.y+I.player.height*.5,t.z)):this.authGhost.visible=!1;const i=e.ball.prediction.points,s=Math.min(i.length,200);for(let r=0;r<s;r++)this.trajPositions[r*3]=i[r].x,this.trajPositions[r*3+1]=i[r].y,this.trajPositions[r*3+2]=i[r].z;this.trajLine.geometry.setDrawRange(0,s),this.trajLine.geometry.attributes.position.needsUpdate=!0;const o=new Set;for(const r of e.players){o.add(r.id);let a=this.reachRings.get(r.id);a||(a=this.createCircleLoop(1,r.team==="A"?3725737:16746375),this.reachRings.set(r.id,a),this.group.add(a));const c=r.diveTimer>0?I.touch.diveReach:r.isGrounded?I.touch.groundReach:I.touch.airReach;a.position.set(r.position.x,r.position.y+.06,r.position.z),a.scale.set(c,1,c);let l=this.blockBoxes.get(r.id);if(!l){const d=new Lh(new it(I.touch.blockHalfWidth*2,1.4,I.touch.blockDepth*2));l=new Ph(d,new Ji({color:16766011})),this.blockBoxes.set(r.id,l),this.group.add(l)}l.visible=r.isBlocking,l.position.set(r.position.x,r.position.y+2.1,r.position.z);let u=this.aiMarkers.get(r.id);u||(u=new U(new nu(.18,0),new ht({color:r.team==="A"?7651580:16755021})),this.aiMarkers.set(r.id,u),this.group.add(u)),u.visible=r.controller==="bot",u.position.set(r.aiTargetX,.25,r.aiTargetZ)}for(const[r,a]of this.reachRings)o.has(r)||(this.group.remove(a),this.reachRings.delete(r));for(const[r,a]of this.blockBoxes)o.has(r)||(this.group.remove(a),this.blockBoxes.delete(r));for(const[r,a]of this.aiMarkers)o.has(r)||(this.group.remove(a),this.aiMarkers.delete(r))}createCircleLoop(e,t){const i=[];for(let r=0;r<24;r++){const a=r/24*Math.PI*2;i.push(new L(Math.cos(a)*e,0,Math.sin(a)*e))}const o=new At().setFromPoints(i);return new gx(o,new Ji({color:t}))}}const na=Math.PI/180,tE=new L(0,1,0),An=new L(0,.13,0),mn=new L(.158*.92,.158*1.1,.158*.98),_c=.72,Zi=.78;function yo(n,e,t){const i=n*na,s=e*na,o=t*na;return r=>{const a=Math.cos(r);return a>=0?s+(i-s)*a:s+(o-s)*-a}}function zs(n,e,t,i=new L){const s=Math.sin(e);return i.set(An.x+s*Math.sin(n)*(mn.x+t),An.y+Math.cos(e)*(mn.y+t),An.z+s*Math.cos(n)*(mn.z+t))}function nE(n,e){const t=Math.sin(e);return new L(t*Math.sin(n)/mn.x,Math.cos(e)/mn.y,t*Math.cos(n)/mn.z).normalize()}function fd(n,e,t=.0015,i=56,s=18){const o=s+2,r=[],a=[],c=new L;for(let h=0;h<=i;h++){const f=Math.PI+h/i*Math.PI*2,p=n(f);for(let y=0;y<=s;y++)zs(f,y/s*p,e,c),r.push(c.x,c.y,c.z);zs(f,p,t,c),r.push(c.x,c.y,c.z)}for(let h=0;h<i;h++)for(let f=0;f<o-1;f++){const p=h*o+f,y=(h+1)*o+f,g=h*o+f+1,m=(h+1)*o+f+1;a.push(p,g,y,y,g,m)}const l=new At;l.setAttribute("position",new tt(r,3)),l.setIndex(a),l.computeVertexNormals();const u=l.getAttribute("normal"),d=new L;for(let h=0;h<o;h++){const f=h,p=i*o+h;d.set(u.getX(f)+u.getX(p),u.getY(f)+u.getY(p),u.getZ(f)+u.getZ(p)).normalize(),u.setXYZ(f,d.x,d.y,d.z),u.setXYZ(p,d.x,d.y,d.z)}for(let h=0;h<=i;h++)u.setXYZ(h*o,0,1,0);return u.needsUpdate=!0,l}function pd(n,e,t,i){const s=[];for(let a=0;a<48;a++){const c=a/48*Math.PI*2,l=n(c),u=Ub.clamp((e(c)-l)/.12+.5,0,1),d=.003+i*.7+u*t;s.push(zs(c,l,d))}const r=new Ds(s,!0,"centripetal");return new Ki(r,96,i,10,!0)}function iE(n,e,t,i,s){const o=new jo,r=.08*Math.PI,a=.92*Math.PI,c=24;for(let l=0;l<=c;l++){const u=r+(a-r)*l/c,d=t*Math.cos(u),h=i*Math.sin(u);l===0?o.moveTo(d,h):o.lineTo(d,h)}for(let l=c;l>=0;l--){const u=r+(a-r)*l/c;o.lineTo(n*Math.cos(u),e*Math.sin(u))}return o.closePath(),new wa(o,{depth:s,bevelEnabled:!0,bevelThickness:.003,bevelSize:.003,bevelSegments:2,curveSegments:6})}function bc(n,e){const t=n*.5,i=n*.44,s=.096,o=-.022,r=new jo;r.absarc(0,s,t,0,Math.PI,!1),r.absarc(0,o,i,Math.PI,Math.PI*2,!1),r.closePath();const a=new wa(r,{depth:e,bevelEnabled:!0,bevelThickness:.0035,bevelSize:.003,bevelSegments:3,curveSegments:18});return a.rotateX(Math.PI/2),a}const sE=[[.148,-.07],[.152,.03],[.161,.12],[.178,.21],[.194,.29],[.202,.36],[.197,.42],[.165,.468],[.112,.503],[.07,.53]],md=[[.212,-.055],[.204,0],[.198,.07],[.206,.18],[.22,.28],[.226,.36],[.22,.42],[.188,.47],[.133,.507],[.099,.526]],oE=[[.212,-.055],[.204,0],[.198,.07],[.206,.18],[.22,.28],[.224,.355],[.216,.4]];function gd(n,e=40){return new qo(n.map(([t,i])=>new he(t,i)),e,Math.PI,Math.PI*2)}function rE(n,e){if(e<=n[0][1])return n[0][0];for(let t=0;t<n.length-1;t++){const[i,s]=n[t],[o,r]=n[t+1];if(e>=s&&e<=r){const a=(e-s)/Math.max(1e-6,r-s);return i+(o-i)*a}}return n[n.length-1][0]}function aE(n,e,t,i,s=Zi){const o=rE(n,t)+i;return new L(Math.sin(e)*o,t,Math.cos(e)*o*s)}function _o(n,e,t,i,s){const o=new U(new li(n,e,10,56),i);return o.rotation.x=Math.PI/2,o.scale.set(1,t,1),o.position.y=s,o.castShadow=!0,o}function vd(n,e,t){const i=document.createElement("canvas");i.width=256,i.height=64;const s=i.getContext("2d");s.clearRect(0,0,i.width,i.height);const o=e?"rgba(12, 166, 120, 0.92)":t==="A"?"rgba(24, 100, 171, 0.84)":"rgba(217, 72, 15, 0.84)";s.fillStyle=o,s.beginPath(),s.roundRect(14,12,228,40,20),s.fill(),s.strokeStyle=e?"#ffe066":"rgba(255,255,255,0.68)",s.lineWidth=e?3.5:2,s.stroke(),s.font='bold 24px "Plus Jakarta Sans", system-ui, sans-serif',s.textAlign="center",s.textBaseline="middle",s.fillStyle="#ffffff";const r=n.length>13?n.slice(0,12)+"…":n;s.fillText(r,128,33);const a=new Ln(i);a.colorSpace=Bt;const c=new cp({map:a,transparent:!0,depthTest:!1}),l=new dx(c);return l.scale.set(1.65,.42,1),l.renderOrder=10,l}function yd(n,e,t,i,s){const a=document.createElement("canvas");a.width=512,a.height=256;const c=a.getContext("2d");if(c.fillStyle=e,c.fillRect(0,0,512,256),n==="volleyball_jersey")c.fillStyle=t,c.fillRect(0,74,512,24),c.fillStyle="rgba(255,255,255,0.28)",c.fillRect(0,102,512,6),c.fillStyle="rgba(10, 22, 40, 0.2)",c.fillRect(116,0,24,256),c.fillRect(372,0,24,256),c.fillStyle=s,c.beginPath(),c.moveTo(161,0),c.lineTo(178,19),c.lineTo(216,37),c.lineTo(256,55),c.lineTo(296,37),c.lineTo(334,19),c.lineTo(351,0),c.closePath(),c.fill();else if(n==="tank_top")c.fillStyle=t,c.fillRect(122,0,12,256),c.fillRect(378,0,12,256);else if(n==="short_sleeve")c.fillStyle=t,c.fillRect(0,84,512,12),c.fillRect(0,102,512,6);else{c.fillStyle=t,c.beginPath(),c.moveTo(96,56),c.lineTo(256,104),c.lineTo(416,56),c.lineTo(416,84),c.lineTo(256,132),c.lineTo(96,84),c.closePath(),c.fill(),c.fillStyle="rgba(255,255,255,0.32)",c.fillRect(248,0,16,52),c.fillStyle="rgba(10,22,40,0.45)";for(let h=0;h<2;h++)c.beginPath(),c.arc(256,14+h*20,3.5,0,Math.PI*2),c.fill()}c.fillStyle="rgba(255, 255, 255, 0.045)";for(let h=4;h<256;h+=8)for(let f=h%16===0?0:4;f<512;f+=8)c.fillRect(f,h,2,2);const l=c.createLinearGradient(0,0,0,256);l.addColorStop(0,"rgba(255,255,255,0.09)"),l.addColorStop(.5,"rgba(0,0,0,0)"),l.addColorStop(1,"rgba(0,0,0,0.18)"),c.fillStyle=l,c.fillRect(0,0,512,256);const u=String(Math.max(1,Math.min(99,Math.round(i))));c.textAlign="center",c.textBaseline="middle",c.lineJoin="round",c.lineWidth=6,c.strokeStyle="rgba(10, 22, 40, 0.5)",c.fillStyle="#ffffff",c.font='900 64px "Plus Jakarta Sans", system-ui, sans-serif',c.strokeText(u,256,166),c.fillText(u,256,166),c.font='900 92px "Plus Jakarta Sans", system-ui, sans-serif';for(const h of[0,512])c.strokeText(u,h,150),c.fillText(u,h,150);const d=new Ln(a);return d.colorSpace=Bt,d.anisotropy=4,d}function cE(n){const e=n.team==="A",t=n.slotIndex+(e?0:4),i=["#f7cfa8","#f2c29b","#e0a97e","#c68652","#9e6238","#fad7b8"],s=["#1c1917","#54351f","#d8a846","#231a14","#b54524","#3b281c"],o=["#3d2514","#14171f","#1c7ed6","#2f9e44"],r=["short","medium","spiky","wavy","curly","long"],a=["natural","thick","determined","arched"],c=["volleyball_jersey","tank_top","short_sleeve","sport_shirt"],l=["volleyball_shorts","sport_shorts","striped_shorts"],u=["none","headband","none","visor","none","cap"],d=["short","long","short","none"];return{...It,skinColor:i[t%i.length],hairStyle:r[(t*3+1)%r.length],hairColor:s[(t*2+1)%s.length],eyeColor:o[t%o.length],eyebrowStyle:a[t%a.length],topStyle:c[n.slotIndex%c.length],topColor:e?"#1c7ed6":"#f76707",topAccentColor:e?"#74c0fc":"#ffd43b",jerseyNumber:n.slotIndex+1,bottomStyle:l[t%l.length],bottomColor:e?"#162b4d":"#26293d",shoeStyle:t%5===4?"flip_flop":"sneaker",shoeColor:e?"#f8f9fa":"#fff3bf",headAccessory:u[t%u.length],accessoryColor:e?"#74c0fc":"#ffd43b",wristbands:n.slotIndex%2===0?"both":"right",socks:t%5===4?"none":d[t%d.length]}}const lE={buzz:{front:54,side:80,back:110,t:.006},short:{front:50,side:80,back:112,t:.016},medium:{front:56,side:88,back:118,t:.022},long:{front:54,side:92,back:122,t:.022},spiky:{front:52,side:80,back:112,t:.014},wavy:{front:54,side:86,back:118,t:.02},curly:{front:50,side:84,back:116,t:.024}};function cn(n){for(;n.children.length>0;){const e=n.children[0];n.remove(e),e.traverse(t=>{t instanceof U&&t.geometry.dispose()})}}function gt(n,e,t){return n.userData.layer=e,n.name=`${e}:${t}`,n}class _d{root=new $e;bodyPivot=new $e;upperBody=new $e;headPivot=new $e;leftArm;rightArm;leftLeg;rightLeg;shadowDisc;localRing=null;hairGroup=new $e;eyebrowGroup=new $e;headAccGroup=new $e;topGroup=new $e;shortsBodyGroup=new $e;shirtMat;topSolidMat;topAccentMat;shortsMat;skinMat;hairMat;eyeMat;accessoryMat;shoeMat;shoeSoleMat;sockMat;whiteMat;pupilMat;mouthMat;shirtTex;nameTag;displayedName;isLocal;walkPhase=0;idlePhase;celebrateTimer=0;smoothBodyY=0;smoothBodyPitch=0;prevGrounded=!0;currentHairline=yo(50,80,112);currentHairT=.016;layerVisibility={body:!0,face:!0,hair:!0,top:!0,bottom:!0,shoes:!0,accessories:!0};constructor(e,t,i,s=!0){this.isLocal=t,this.displayedName=e.name,this.idlePhase=e.slotIndex*1.7+(e.team==="A"?0:2.3);const o=t&&i?i:cE(e);if(this.shirtTex=yd(o.topStyle,o.topColor,o.topAccentColor,o.jerseyNumber,o.skinColor),this.shirtMat=new we({map:this.shirtTex,roughness:.66,metalness:.02,side:Je}),this.topSolidMat=new we({color:o.topColor,roughness:.66,metalness:.02,side:Je}),this.topAccentMat=new we({color:o.topAccentColor,roughness:.55}),this.shortsMat=new we({color:o.bottomColor,roughness:.74,side:Je}),this.skinMat=new we({color:o.skinColor,roughness:.6,metalness:.02}),this.hairMat=new we({color:o.hairColor,roughness:.78,side:Je}),this.eyeMat=new we({color:o.eyeColor,roughness:.3}),this.accessoryMat=new we({color:o.accessoryColor,roughness:.5,side:Je}),this.shoeMat=new we({color:o.shoeColor,roughness:.52}),this.shoeSoleMat=new we({color:16054008,roughness:.75}),this.sockMat=new we({color:16316922,roughness:.82,side:Je}),this.whiteMat=new we({color:16777215,roughness:.4}),this.pupilMat=new we({color:921621,roughness:.2}),this.mouthMat=new we({color:10181194,roughness:.7}),this.shadowDisc=new U(new hn(1.18,1.18),new ht({map:Cp(),transparent:!0,opacity:.72,depthWrite:!1})),this.shadowDisc.rotation.x=-Math.PI/2,this.shadowDisc.position.y=.018,this.root.add(this.shadowDisc),!t){const h=.96+(e.slotIndex*3+(e.team==="B"?1:0))%4*.025;this.bodyPivot.scale.setScalar(h)}t&&s&&(this.localRing=new U(new Bn(.54,.7,32),new ht({color:16769126,transparent:!0,opacity:.86,side:Je,depthWrite:!1})),this.localRing.rotation.x=-Math.PI/2,this.localRing.position.y=.022,this.root.add(this.localRing)),this.root.add(this.bodyPivot),gt(this.shortsBodyGroup,"bottom","shorts-body"),this.bodyPivot.add(this.shortsBodyGroup),this.upperBody.position.set(0,.92,0),this.bodyPivot.add(this.upperBody);const r=gt(new U(gd(sE,36),this.skinMat),"body","torso");r.scale.z=_c,r.castShadow=!0,this.upperBody.add(r),gt(this.topGroup,"top","shirt"),this.upperBody.add(this.topGroup);const a=gt(new U(new st(.062,.074,.15,18),this.skinMat),"body","neck");a.scale.z=.86,a.position.y=.55,a.castShadow=!0,this.upperBody.add(a),this.headPivot.position.set(0,.62,.01),this.upperBody.add(this.headPivot);const c=gt(new U(new Ye(.158,28,20),this.skinMat),"body","skull");c.scale.set(.92,1.1,.98),c.position.copy(An),c.castShadow=!0,this.headPivot.add(c);const l=gt(new U(new Ye(.019,12,10),this.skinMat),"body","nose");l.scale.set(.85,.9,1.25),l.position.set(0,.114,.156),this.headPivot.add(l);const u=new ht({color:15764620,transparent:!0,opacity:.24,depthWrite:!1});for(const h of[-1,1]){const f=gt(new U(new Ye(.032,12,10),this.skinMat),"body",h<0?"ear-left":"ear-right");f.scale.set(.55,1.1,.8),f.position.set(h*.146,.122,-.005),this.headPivot.add(f);const p=gt(new U(new Ye(.026,14,12),this.whiteMat),"face","eye-white");p.scale.set(1.02,.9,.52),p.position.set(h*.052,.146,.138),this.headPivot.add(p);const y=gt(new U(new Ye(.016,12,10),this.eyeMat),"face","iris");y.position.set(h*.052,.145,.146),this.headPivot.add(y);const g=gt(new U(new Ye(.009,8,8),this.pupilMat),"face","pupil");g.position.set(h*.052,.145,.154),this.headPivot.add(g);const m=gt(new U(new Ye(.0048,8,8),this.whiteMat),"face","eye-highlight");m.position.set(h*.052+.006,.151,.16),this.headPivot.add(m);const _=gt(new U(new Cn(.02,12),u),"face","cheek");_.scale.set(1.25,.72,1),_.position.set(h*.088,.104,.135),_.rotation.y=h*.45,this.headPivot.add(_)}const d=gt(new U(new li(.032,.0068,8,16,Math.PI*.72),this.mouthMat),"face","mouth");d.rotation.z=Math.PI+Math.PI*.14,d.position.set(0,.088,.146),this.headPivot.add(d),gt(this.eyebrowGroup,"face","eyebrows"),gt(this.hairGroup,"hair","hair"),gt(this.headAccGroup,"accessories","head-accessory"),this.headPivot.add(this.eyebrowGroup,this.hairGroup,this.headAccGroup),this.leftArm=this.createArticulatedArm(-.26,.44),this.rightArm=this.createArticulatedArm(.26,.44),this.upperBody.add(this.leftArm.shoulder,this.rightArm.shoulder),this.leftLeg=this.createArticulatedLeg(-.115,.8),this.rightLeg=this.createArticulatedLeg(.115,.8),this.bodyPivot.add(this.leftLeg.hip,this.rightLeg.hip),this.nameTag=vd(e.name,t,e.team),this.nameTag.position.set(0,2.38,0),this.nameTag.visible=s,this.root.add(this.nameTag),this.applyAppearance(o)}createArticulatedArm(e,t){const i=new $e;i.position.set(e,t,0);const s=gt(new U(new Ye(.068,22,16),this.skinMat),"body","deltoid");s.castShadow=!0,i.add(s);const o=gt(new U(new Ut(.052,.17,8,16),this.skinMat),"body","upper-arm");o.position.y=-.14,o.castShadow=!0,i.add(o);const r=gt(new $e,"top","sleeve");i.add(r);const a=new $e;a.position.set(0,-.28,0),i.add(a);const c=gt(new U(new Ye(.047,14,10),this.skinMat),"body","elbow");a.add(c);const l=gt(new U(new Ut(.044,.16,8,16),this.skinMat),"body","forearm");l.position.y=-.125,l.castShadow=!0,a.add(l);const u=gt(new $e,"accessories","wristband");a.add(u);const d=gt(new U(new Ut(.035,.05,6,12),this.skinMat),"body","hand");d.scale.set(.85,1,1.18),d.position.set(0,-.285,.008),d.castShadow=!0,a.add(d);const h=gt(new U(new Ut(.012,.03,4,8),this.skinMat),"body","thumb");return h.position.set(0,-.27,.042),h.rotation.x=.55,a.add(h),{shoulder:i,elbow:a,sleeveGroup:r,wristbandGroup:u}}createArticulatedLeg(e,t){const i=new $e;i.position.set(e,t,0);const s=gt(new U(new Ut(.07,.26,8,16),this.skinMat),"body","thigh");s.position.y=-.21,s.castShadow=!0,i.add(s);const o=gt(new $e,"bottom","shorts-leg");i.add(o);const r=new $e;r.position.set(0,-.4,0),i.add(r);const a=gt(new U(new Ye(.058,14,10),this.skinMat),"body","knee");a.position.z=.006,r.add(a);const c=gt(new U(new Ut(.054,.24,8,16),this.skinMat),"body","calf");c.position.y=-.17,c.castShadow=!0,r.add(c);const l=gt(new $e,"shoes","socks");r.add(l);const u=new $e;return u.name="feet",r.add(u),{hip:i,knee:r,shortsGroup:o,sockGroup:l,footGroup:u}}setLayerVisibility(e){for(const t of Ls)typeof e[t]=="boolean"&&(this.layerVisibility[t]=e[t]);this.applyLayerVisibility()}applyLayerVisibility(){this.root.traverse(e=>{const t=e.userData.layer;t&&(e.visible=this.layerVisibility[t])})}applyAppearance(e){this.skinMat.color.set(e.skinColor),this.hairMat.color.set(e.hairColor),this.eyeMat.color.set(e.eyeColor),this.topSolidMat.color.set(e.topColor),this.topAccentMat.color.set(e.topAccentColor),this.shortsMat.color.set(e.bottomColor),this.accessoryMat.color.set(e.accessoryColor),this.shoeMat.color.set(e.shoeColor);const t=yd(e.topStyle,e.topColor,e.topAccentColor,e.jerseyNumber,e.skinColor);this.shirtMat.map=t,this.shirtMat.needsUpdate=!0,this.shirtTex.dispose(),this.shirtTex=t,this.rebuildEyebrows(e),this.rebuildHair(e),this.rebuildHeadAccessory(e),this.rebuildTop(e),this.rebuildBottoms(e),this.rebuildWristbands(e),this.rebuildSocks(e),this.rebuildShoes(e),this.applyLayerVisibility()}rebuildEyebrows(e){cn(this.eyebrowGroup);for(const t of[-1,1]){let i=.011,s=.048,o=t*-.06,r=.178;e.eyebrowStyle==="thick"?(i=.019,s=.054,o=t*-.04):e.eyebrowStyle==="arched"?(i=.01,s=.05,o=t*.18,r=.184):e.eyebrowStyle==="determined"&&(i=.015,s=.052,o=t*-.24,r=.175);const a=new U(new it(s,i,.014),this.hairMat);a.position.set(t*.052,r,.143),a.rotation.z=o,this.eyebrowGroup.add(a)}}addHairPiece(e,t,i,s,o,r=0,a=0){const c=new U(e,this.hairMat);zs(t,i,s,c.position);const l=nE(t,i);return r&&l.add(new L(0,0,-r)).normalize(),c.quaternion.setFromUnitVectors(tE,l),a&&c.rotateY(a),c.scale.set(o[0],o[1],o[2]),c.castShadow=!0,this.hairGroup.add(c),c}rebuildHair(e){cn(this.hairGroup);const t=lE[e.hairStyle],i=yo(t.front,t.side,t.back),s=t.t;this.currentHairline=i,this.currentHairT=s;const o=e.headAccessory==="cap",r=new U(fd(i,s),this.hairMat);switch(r.castShadow=!0,r.name="hair:shell",this.hairGroup.add(r),e.hairStyle){case"buzz":return;case"short":{o||this.addHairPiece(new Ye(.07,18,12),.05,.42,s-.032,[1.35,.55,1.05],.25);return}case"medium":{o||this.addHairPiece(new Ye(.08,18,12),.38,.62,s-.036,[1.45,.5,1],0,.5),this.addHairPiece(new Ye(.095,18,12),Math.PI,1.85,s-.048,[1.55,.55,1.05]);for(const a of[-1,1])this.addHairPiece(new Ye(.06,14,10),a*1.85,1.38,s-.03,[.9,.5,1.45]);return}case"long":{for(const[d,h]of[[1,0],[.93,.012]]){const f=new U(new st(1,.9,.34,28,1,!0,Math.PI-1.3,2.6),this.hairMat);f.scale.set((mn.x+s-h)*d,1,(mn.z+s-h)*d),f.position.set(0,An.y-.17,An.z-.004),f.castShadow=!0,this.hairGroup.add(f)}const a=[],c=(mn.x+s)*.9-.006,l=(mn.z+s)*.9-.006;for(let d=0;d<=24;d++){const h=Math.PI-1.3+2.6*d/24;a.push(new L(Math.sin(h)*c,An.y-.34,An.z-.004+Math.cos(h)*l))}const u=new U(new Ki(new Ds(a),28,.01,8,!1),this.hairMat);u.castShadow=!0,this.hairGroup.add(u);for(const d of[-1,1]){const h=new U(new Ut(.03,.15,6,10),this.hairMat);h.position.set(d*(mn.x+s-.014),An.y-.085,-.035),h.rotation.z=d*.05,h.castShadow=!0,this.hairGroup.add(h)}o||this.addHairPiece(new Ye(.08,18,12),-.35,.6,s-.038,[1.45,.48,1],0,-.5);return}case"spiky":{if(o)return;const a=new is(.036,.11,8);a.translate(0,.055,0);const c=[[0,.05,1],[0,.4,1],[.5,.45,.95],[-.5,.45,.95],[.22,.72,.85],[-.22,.72,.85],[1.1,.62,.9],[-1.1,.62,.9],[1.8,.7,.85],[-1.8,.7,.85],[2.5,.6,.9],[-2.5,.6,.9],[Math.PI,.55,.95]];for(const[l,u,d]of c)this.addHairPiece(a.clone(),l,u,s-.006,[d,d,d],.55);a.dispose();return}case"wavy":{const a=new Ye(.042,14,10),c=16;for(let l=0;l<c;l++){const u=l/c*Math.PI*2,d=i(u);this.addHairPiece(a.clone(),u,d-.13,s*.45,[1.3,.55,1.05],0,u),o||this.addHairPiece(a.clone(),u+.2,d-.42,s*.4,[1.2,.5,1],0,u)}a.dispose(),o||this.addHairPiece(new Ye(.075,18,12),.15,.3,s-.035,[1.35,.5,1.15],.2);return}case"curly":{const a=new Ye(.046,14,10);[[.12,3],[.42,8],[.72,11],[1.02,13],[1.32,13],[1.62,11],[1.9,8]].forEach(([l,u],d)=>{if(!(o&&l<1.15))for(let h=0;h<u;h++){const f=h/u*Math.PI*2+d*.35;if(l>i(f)-.07)continue;const p=.9+(h*7+d*3)%5*.05;this.addHairPiece(a.clone(),f,l,s*.35,[p,p*.85,p])}}),a.dispose();return}}}rebuildHeadAccessory(e){if(cn(this.headAccGroup),e.headAccessory==="none")return;const t=this.currentHairline,i=this.currentHairT;if(e.headAccessory==="headband"){const r=yo(62,76,96),a=new U(pd(r,t,i,.017),this.accessoryMat);a.castShadow=!0,this.headAccGroup.add(a);const c=r(Math.PI),l=zs(Math.PI,c,i+.022),u=new U(new Ye(.02,10,8),this.accessoryMat);u.position.copy(l),this.headAccGroup.add(u);for(const d of[-1,1]){const h=new U(new it(.024,.11,.008),this.accessoryMat);h.position.set(l.x+d*.016,l.y-.055,l.z-.012),h.rotation.set(.32,0,d*.2),this.headAccGroup.add(h)}return}if(e.headAccessory==="cap"){const r=i+.014,a=yo(60,80,100),c=new U(fd(a,r,.002,56,16),this.accessoryMat);c.castShadow=!0,this.headAccGroup.add(c);const l=new U(new Ye(.016,10,8),this.topAccentMat);zs(0,0,r+.004,l.position),this.headAccGroup.add(l),this.addBrim(a(0),r,.13,.012);return}const s=yo(62,78,96),o=new U(pd(s,t,i,.016),this.accessoryMat);o.castShadow=!0,this.headAccGroup.add(o),this.addBrim(s(0),i*.3+.012,.12,.011)}addBrim(e,t,i,s){const o=Math.sin(e),r=o*(mn.x+t),a=o*(mn.z+t),c=An.y+Math.cos(e)*(mn.y+t),l=new U(iE(r*.9,a*.9,r+.014,a+i,s),this.accessoryMat);l.rotation.x=Math.PI/2+.1,l.position.set(An.x,c+s*.5,An.z),l.castShadow=!0,this.headAccGroup.add(l)}rebuildTop(e){cn(this.topGroup),cn(this.leftArm.sleeveGroup),cn(this.rightArm.sleeveGroup);const t=e.topStyle==="tank_top",i=t?oE:md,s=new U(gd(i,44),this.shirtMat);s.scale.z=Zi,s.castShadow=!0,s.receiveShadow=!0,s.name="top:shirt-body",this.topGroup.add(s);const o=_o(i[0][0]-.002,.011,Zi,this.topAccentMat,i[0][1]);o.name="top:hem",this.topGroup.add(o);const r=i[i.length-1];if(t){this.topGroup.add(_o(r[0]-.002,.01,Zi,this.topAccentMat,r[1]));for(const c of[-1,1]){const l=new Ds([new L(c*.112,.392,.148),new L(c*.128,.468,.102),new L(c*.138,.508,0),new L(c*.128,.468,-.098),new L(c*.112,.392,-.144)]),u=new U(new Ki(l,24,.019,8,!1),this.topSolidMat);u.scale.z=1,u.castShadow=!0,u.name="top:strap",this.topGroup.add(u)}return}if(e.topStyle==="volleyball_jersey"){const l=[[0,.462],[28,.49],[55,.512],[95,.524],[140,.525],[180,.525],[-140,.525],[-95,.524],[-55,.512],[-28,.49]].map(([h,f])=>aE(md,h*na,f,.006)),u=new Ds(l,!0,"centripetal"),d=new U(new Ki(u,80,.011,8,!0),this.topAccentMat);d.name="top:v-neck",this.topGroup.add(d)}else if(e.topStyle==="short_sleeve"){const c=_o(r[0]-.002,.015,Zi,this.topAccentMat,r[1]);c.name="top:collar",this.topGroup.add(c)}else{const c=new U(new st(.112,.1,.048,32,1,!0),this.topSolidMat);c.scale.z=Zi,c.position.y=r[1]+.022,c.name="top:polo-collar",this.topGroup.add(c);const l=_o(.112,.008,Zi,this.topAccentMat,r[1]+.046);this.topGroup.add(l)}const a=e.topStyle==="volleyball_jersey"?.075:e.topStyle==="short_sleeve"?.15:.14;for(const c of[this.leftArm,this.rightArm]){const l=new U(new Ye(.079,22,12,0,Math.PI*2,0,Math.PI/2),this.topSolidMat);l.castShadow=!0,c.sleeveGroup.add(l);const u=new U(new st(.079,.072,a,22,1,!0),this.topSolidMat);u.position.y=-a/2,u.castShadow=!0,c.sleeveGroup.add(u);const d=new U(new li(.072,.009,8,28),this.topAccentMat);d.rotation.x=Math.PI/2,d.position.y=-a,c.sleeveGroup.add(d)}}rebuildBottoms(e){cn(this.shortsBodyGroup),cn(this.leftLeg.shortsGroup),cn(this.rightLeg.shortsGroup);const t=[[.128,.7],[.162,.735],[.175,.8],[.172,.865],[.165,.912],[.158,.935]],i=new U(new qo(t.map(([l,u])=>new he(l,u)),36),this.shortsMat);i.scale.z=_c,i.castShadow=!0,i.name="bottom:shorts-body",this.shortsBodyGroup.add(i),this.shortsBodyGroup.add(_o(.16,.011,_c,this.topAccentMat,.928));for(const l of[-1,1]){const u=new U(new Ut(.005,.046,4,6),this.whiteMat);u.position.set(l*.016,.896,.122),u.rotation.z=l*.15,this.shortsBodyGroup.add(u)}const s=e.bottomStyle!=="volleyball_shorts",o=s?.25:.17,r=s?.096:.094,a=s?.093:.088,c=[[this.leftLeg,-1],[this.rightLeg,1]];for(const[l,u]of c){const d=new U(new st(r,a,o,24,1,!0),this.shortsMat);d.position.y=.02-o/2,d.castShadow=!0,l.shortsGroup.add(d);const h=new U(new li(a,.008,8,30),this.shortsMat);if(h.rotation.x=Math.PI/2,h.position.y=.02-o,l.shortsGroup.add(h),e.bottomStyle==="striped_shorts"){const f=u>0?Math.PI/2:-Math.PI/2,p=new U(new st(r+.0025,a+.0025,o-.01,8,1,!0,f-.18,.36),this.topAccentMat);p.position.y=.02-o/2,l.shortsGroup.add(p)}}}rebuildWristbands(e){if(cn(this.leftArm.wristbandGroup),cn(this.rightArm.wristbandGroup),e.wristbands==="none")return;const t=i=>{const s=new U(new st(.049,.048,.058,18),this.accessoryMat);s.position.y=-.205,i.wristbandGroup.add(s)};e.wristbands==="both"?(t(this.leftArm),t(this.rightArm)):e.wristbands==="right"&&t(this.rightArm)}rebuildSocks(e){if(cn(this.leftLeg.sockGroup),cn(this.rightLeg.sockGroup),e.socks==="none")return;const t=e.socks==="long",i=t?.2:.07,s=t?-.14:-.275;for(const o of[this.leftLeg,this.rightLeg]){const r=new U(new st(.06,.057,i,18,1,!0),this.sockMat);r.position.y=s-i/2,o.sockGroup.add(r);const a=new U(new li(.06,.007,6,24),this.sockMat);a.rotation.x=Math.PI/2,a.position.y=s,o.sockGroup.add(a);const c=new U(new st(.0615,.061,.016,18,1,!0),this.topAccentMat);c.position.y=s-.022,o.sockGroup.add(c)}}rebuildShoes(e){cn(this.leftLeg.footGroup),cn(this.rightLeg.footGroup);const t=[[this.leftLeg,-1],[this.rightLeg,1]];for(const[i,s]of t){const o=e.shoeStyle==="barefoot",r=e.shoeStyle==="flip_flop",a=o||r?.041:.034,c=o||r?.115:.092,l=gt(new U(new Ut(a,c,6,14),this.skinMat),"body","foot");if(l.rotation.x=Math.PI/2,l.scale.set(1.02,1,.64),l.position.set(0,r?-.356:o?-.375:-.362,r?.044:.048),l.castShadow=!0,i.footGroup.add(l),o)continue;const u=gt(new $e,"shoes",e.shoeStyle);if(i.footGroup.add(u),r){const y=new U(bc(.094,.012),this.shoeMat);y.position.set(0,-.382,-.004),y.castShadow=!0,u.add(y);const g=new U(bc(.092,.006),this.shoeSoleMat);g.position.set(0,-.394,-.004),u.add(g);const m=-s*.008,_=new U(new st(.0065,.007,.048,10),this.shoeMat);_.position.set(m,-.358,.114),_.rotation.x=-.22,u.add(_);for(const v of[-1,1]){const w=new Ds([new L(m,-.334,.108),new L(m+v*.02,-.324,.078),new L(v*.042,-.334,.036),new L(v*.046,-.382,.002)]),x=new U(new Ki(w,18,.0075,8,!1),this.shoeMat);x.castShadow=!0,u.add(x)}const b=new U(new Ye(.009,8,8),this.topAccentMat);b.position.set(s*.042,-.336,.034),b.scale.set(.7,.7,1.3),u.add(b);continue}const d=new U(bc(.098,.022),this.shoeSoleMat);d.position.set(0,-.376,-.002),d.castShadow=!0,u.add(d);const h=new U(new Ut(.046,.108,8,18),this.shoeMat);h.rotation.x=Math.PI/2,h.scale.set(1.02,1,.76),h.position.set(0,-.352,.044),h.castShadow=!0,u.add(h);const f=new U(new st(.052,.05,.056,20),this.shoeMat);f.position.set(0,-.338,-.006),f.castShadow=!0,u.add(f);for(let y=0;y<3;y++){const g=new U(new Ut(.0042,.036,4,8),this.topAccentMat);g.rotation.z=Math.PI/2,g.position.set(0,-.314-y*.007,.042+y*.02),u.add(g)}const p=new U(new st(.0525,.051,.034,14,1,!0,Math.PI-.55,1.1),this.topAccentMat);p.position.set(0,-.346,-.006),u.add(p)}}triggerCelebration(e=1.45){this.celebrateTimer=Math.max(this.celebrateTimer,e)}consumeGroundTransition(e){const t=this.prevGrounded;return this.prevGrounded=e,t&&!e?"jumped":!t&&e?"landed":null}syncShowcase(e,t){this.idlePhase+=e*2.6;const i=Math.sin(this.idlePhase)*.012;this.bodyPivot.position.set(0,i,0),this.bodyPivot.rotation.set(0,t,0),this.upperBody.rotation.set(.03+i*.5,0,0),this.headPivot.rotation.set(0,Math.sin(this.idlePhase*.45)*.1,0),this.leftLeg.hip.rotation.set(-.06,0,-.04),this.rightLeg.hip.rotation.set(.04,0,.04),this.leftLeg.knee.rotation.set(.12,0,0),this.rightLeg.knee.rotation.set(.08,0,0),this.leftArm.shoulder.rotation.set(-.08,0,-.19),this.rightArm.shoulder.rotation.set(-.08,0,.19),this.leftArm.elbow.rotation.set(-.28,0,.03),this.rightArm.elbow.rotation.set(-.28,0,-.03)}blendRot(e,t,i,s,o){e.x+=(t-e.x)*o,e.y+=(i-e.y)*o,e.z+=(s-e.z)*o}sync(e,t){if(e.name!==this.displayedName){this.displayedName=e.name,this.root.remove(this.nameTag);const O=this.nameTag.material;O.map?.dispose(),O.dispose(),this.nameTag=vd(e.name,this.isLocal,e.team),this.root.add(this.nameTag)}const i=Math.max(.001,Math.min(.1,t));this.idlePhase+=i*3.2,this.celebrateTimer>0&&(this.celebrateTimer=Math.max(0,this.celebrateTimer-i)),this.root.position.set(e.position.x,0,e.position.z),this.bodyPivot.rotation.y=e.facingYaw;const s=Math.max(.42,1.02-e.position.y*.24);if(this.shadowDisc.scale.set(s,s,1),this.shadowDisc.material.opacity=Math.max(.18,.74-e.position.y*.22),this.localRing){const O=1+Math.sin(performance.now()*.006)*.06;this.localRing.scale.set(O,O,1)}this.nameTag.position.y=e.position.y+2.34;const o=Math.hypot(e.velocity.x,e.velocity.z);let r=e.position.y,a=0,c=0,l=0,u=0,d=0,h=0,f=0,p=0,y=0,g=0,m=0,_=0,b=0,v=0,w=0,x=0,E=0,A=0,S=0,M=0,R=0,N=0,k=0,V=0,$=16;if(e.diveTimer>0||e.diveRecoveryTimer>0)$=22,a=e.diveTimer>0?1.28:.52*(e.diveRecoveryTimer/.46),r=e.diveTimer>0?.34:.16,d=-.55,f=-2.55,y=-.18,g=-2.55,_=.18,b=-.22,x=-.22,S=.32,R=.18,k=.45,V=.3;else if(e.isBlocking)$=24,c=.06,d=-.25,f=-3.02,y=-.06,g=-3.02,_=.06,b=-.08,x=-.08,S=.14,R=-.1,k=.28,V=.2;else if(e.actionAnimTimer>0){$=26;const O=e.actionAnimTimer;if(e.lastAction==="spike"||e.lastAction==="serve_jump"){const W=Math.max(0,Math.min(1,(.38-O)/.38));c=-.24+W*.56,l=.38-W*.65,d=-.2,g=-3.1+W*3.15,_=-.18,x=-1.15*(1-W),f=-1.85+W*1.45,y=.25,b=-.55-W*.4,S=-.22+W*.35,R=-.12+W*.25,k=.72-W*.35,V=.62-W*.35}else if(e.lastAction==="set"||e.lastAction==="tip")c=-.06,d=-.35,f=-2.35,y=-.28,g=-2.35,_=.28,b=-.65,w=.22,x=-.65,A=-.22,S=-.18,R=-.18,k=.32,V=.32;else if(e.lastAction==="serve_underhand"){const W=Math.max(0,Math.min(1,(.32-O)/.32));c=.22-W*.16,l=-.18+W*.32,d=-.15,g=.55-W*1.85,_=.12,x=-.22,f=-.65,y=-.14,b=-.38,S=-.24,R=.18,k=.38,V=.25}else c=.24,d=-.22,f=-.98,y=.34,g=-.98,_=-.34,b=-.18,x=-.18,S=-.28,R=-.28,k=.5,V=.5}else if(e.isGrounded)if(this.celebrateTimer>0&&o<1.2){$=16;const O=Math.abs(Math.sin(this.idlePhase*2.6));r=e.position.y+O*.22,c=-.06,u=Math.sin(this.idlePhase*2.6)*.08,d=-.22,h=Math.sin(this.idlePhase*1.3)*.18,f=-2.72+Math.sin(this.idlePhase*2.6)*.28,y=-.32,g=-2.72-Math.sin(this.idlePhase*2.6)*.28,_=.32,b=-.32,x=-.32,S=-.16*O,R=-.16*O,k=.35*O,V=.35*O}else if(o>.28){$=18;const O=o>=3.2,W=O?.74:.42,le=O?2.15:2.65;this.walkPhase+=i*o*le;const ae=Math.sin(this.walkPhase)*W,ge=Math.abs(Math.cos(this.walkPhase))*(O?.048:.022);r=e.position.y+ge,c=O?.16:.07,l=Math.sin(this.walkPhase)*(O?.09:.045),u=-Math.cos(this.walkPhase)*(O?.03:.015),d=-.06,S=ae,R=-ae,k=Math.max(.1,-ae*.95+(O?.26:.16)),V=Math.max(.1,ae*.95+(O?.26:.16)),f=-ae*(O?.7:.55)-(O?.18:.08),y=-.12,g=ae*(O?.7:.55)-(O?.18:.08),_=.12,b=O?-.92:-.45,x=O?-.92:-.45}else{$=12;const O=Math.sin(this.idlePhase)*.014;r=e.position.y-.04+O,c=.12+O*.6,d=-.1,h=Math.sin(this.idlePhase*.45)*.06,S=-.18,M=-.05,R=-.18,N=.05,k=.32,V=.32,f=-.34,y=-.16,g=-.34,_=.16,b=-.72,w=.12,x=-.72,A=-.12}else{$=18;const O=e.velocity.y>.5;c=O?-.1:-.04,d=-.18,f=O?-2.15:-1.8,y=-.2,g=O?-2.45:-2.1,_=.22,b=-.45,x=-.82,S=-.24,R=.16,k=O?.68:.48,V=O?.54:.38}const z=1-Math.exp(-$*i);e.isGrounded?this.smoothBodyY+=(r-this.smoothBodyY)*Math.min(1,z*1.25):this.smoothBodyY=r,this.smoothBodyPitch+=(a-this.smoothBodyPitch)*z,this.bodyPivot.position.y=this.smoothBodyY,this.bodyPivot.rotation.x=this.smoothBodyPitch,this.blendRot(this.upperBody.rotation,c,l,u,z),this.blendRot(this.headPivot.rotation,d,h,0,z),this.blendRot(this.leftArm.shoulder.rotation,f,p,y,z),this.blendRot(this.rightArm.shoulder.rotation,g,m,_,z),this.blendRot(this.leftArm.elbow.rotation,b,v,w,z),this.blendRot(this.rightArm.elbow.rotation,x,E,A,z),this.blendRot(this.leftLeg.hip.rotation,S,0,M,z),this.blendRot(this.rightLeg.hip.rotation,R,0,N,z),this.blendRot(this.leftLeg.knee.rotation,k,0,0,z),this.blendRot(this.rightLeg.knee.rotation,V,0,0,z)}dispose(){const e=this.nameTag.material;e.map?.dispose(),e.dispose(),this.shirtTex.dispose()}}const bd=96;class uE{renderer;scene;camera;debugOverlay;container;sunLight;envTexture;mapInstance;ballVisual;playerMeshes=new Map;playerTeams=new Map;sprintDustCooldown=new Map;lastTeamSides={A:1,B:-1};previewMesh=null;localAppearance={...It};localPlayerIdLast="A-0";particles=[];rings=[];particleGeo=new tu(.105,0);sandPuffGeo=new Ye(.085,8,6);confettiGeo=new hn(.14,.085);impactRingGeo=new Bn(.24,.36,24);raycaster=new iS;groundPlane=new oi(new L(0,1,0),0);rayNdc=new he;rayHit=new L;camPos=new L(0,6,15);camLookAt=new L(0,1.8,0);currentFov=I.camera.fov;shakeTimer=0;shakeIntensity=0;crowdExcitement=0;elapsedMenuSec=0;quality="high";constructor(e,t=Qw){this.container=e,this.renderer=new Fw({antialias:!0,powerPreference:"high-performance"}),this.renderer.setSize(e.clientWidth||window.innerWidth,e.clientHeight||window.innerHeight),this.renderer.outputColorSpace=Bt,this.renderer.toneMapping=zf,this.renderer.toneMappingExposure=1.06,e.appendChild(this.renderer.domElement),this.scene=new ap,this.scene.fog=new Jl(14349307,.0036),this.envTexture=$w(this.renderer),this.scene.environment=this.envTexture,this.scene.environmentIntensity=.52,this.camera=new Pn(I.camera.fov,(e.clientWidth||window.innerWidth)/Math.max(1,e.clientHeight||window.innerHeight),.1,260);const i=new Kx(12316671,16110236,.8);this.scene.add(i),this.sunLight=new tS(16774877,1.48),this.sunLight.position.set(16,27,14),this.sunLight.castShadow=!0,this.sunLight.shadow.camera.left=-22,this.sunLight.shadow.camera.right=22,this.sunLight.shadow.camera.top=22,this.sunLight.shadow.camera.bottom=-22,this.sunLight.shadow.camera.near=2,this.sunLight.shadow.camera.far=72,this.sunLight.shadow.bias=-4e-4,this.sunLight.shadow.normalBias=.025,this.scene.add(this.sunLight),this.mapInstance=t.build(this.scene),this.ballVisual=new Xw,this.scene.add(this.ballVisual.group),this.debugOverlay=new eE,this.scene.add(this.debugOverlay.group),this.applyQuality("high"),window.addEventListener("resize",this.onResize)}applyQuality(e){this.quality=e;const t=window.devicePixelRatio||1;e==="low"?(this.renderer.setPixelRatio(Math.min(t,1)),this.renderer.shadowMap.enabled=!1,this.sunLight.castShadow=!1):e==="medium"?(this.renderer.setPixelRatio(Math.min(t,1.5)),this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=Fl,this.sunLight.castShadow=!0,this.sunLight.shadow.mapSize.set(1024,1024),this.sunLight.shadow.map?.dispose(),this.sunLight.shadow.map=null):(this.renderer.setPixelRatio(Math.min(t,2)),this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=Bf,this.sunLight.castShadow=!0,this.sunLight.shadow.mapSize.set(2048,2048),this.sunLight.shadow.map?.dispose(),this.sunLight.shadow.map=null)}resetEntities(){for(const e of this.playerMeshes.values())this.scene.remove(e.root),e.dispose();this.playerMeshes.clear(),this.playerTeams.clear(),this.sprintDustCooldown.clear()}spawnBurst(e,t,i,s=4.5,o="spark"){const r=this.quality==="low"?Math.max(2,Math.floor(i*.45)):i,a=o==="sand"?this.sandPuffGeo:this.particleGeo;for(let c=0;c<r&&!(this.particles.length>=bd);c++){const l=new ht({color:t,transparent:!0,opacity:o==="sand"?.62:.92}),u=new U(a,l);u.position.set(e.x+(Math.random()-.5)*(o==="sand"?.24:.08),e.y,e.z+(Math.random()-.5)*(o==="sand"?.24:.08));const d=Math.random()*Math.PI*2,h=s*(.45+Math.random()*.75),f=o==="sand"?.9+Math.random()*1.9:1.8+Math.random()*3.4,p=new L(Math.cos(d)*h,f,Math.sin(d)*h),y=o==="sand"?.34+Math.random()*.14:.42;this.scene.add(u),this.particles.push({mesh:u,vel:p,life:y,maxLife:y,gravity:o==="sand"?6.5:11,baseScale:o==="sand"?.75+Math.random()*.5:1})}}spawnImpactRing(e,t,i,s=2.4,o=.32,r=.68){if(this.quality==="low"&&this.rings.length>4)return;const a=new ht({color:t,transparent:!0,opacity:r,side:Je,depthWrite:!1}),c=new U(this.impactRingGeo,a);c.position.set(e.x,i?.025:e.y,e.z),i?c.rotation.x=-Math.PI/2:c.lookAt(this.camera.position),c.scale.setScalar(.35),this.scene.add(c),this.rings.push({mesh:c,life:o,maxLife:o,startScale:.35,endScale:s,baseOpacity:r})}spawnPointConfetti(e){const t=this.lastTeamSides[e]??1,i=[16766011,16739179,2148759,3382e3,15754645,16777215],s=this.quality==="low"?10:22;for(let o=0;o<s&&!(this.particles.length>=bd);o++){const r=new ht({color:i[o%i.length],transparent:!0,opacity:.95,side:Je}),a=new U(this.confettiGeo,r);a.position.set((Math.random()-.5)*6.5,2.6+Math.random()*1.4,t*(2.2+Math.random()*3.8)),a.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);const c=new L((Math.random()-.5)*2.8,1.6+Math.random()*2.4,(Math.random()-.5)*2.8),l=new L((Math.random()-.5)*10,(Math.random()-.5)*10,(Math.random()-.5)*10),u=1.15+Math.random()*.45;this.scene.add(a),this.particles.push({mesh:a,vel:c,life:u,maxLife:u,gravity:3.1,spin:l,baseScale:1})}}handleEvents(e){for(const t of e)if(t.type==="touch"&&t.touch){const i=t.touch.goldBonus||t.touch.grade==="perfect"?16769126:t.touch.grade==="good"?6547134:16746375,s=t.touch.touchType==="spike"||t.touch.touchType==="serve_jump",o=t.touch.goldBonus?18:s||t.touch.touchType==="block"?12:6;if(this.spawnBurst(t.touch.position,i,o,t.touch.goldBonus?7:t.touch.grade==="perfect"?5.4:3.6),(s||t.touch.touchType==="block")&&t.touch.grade!=="bad"&&this.spawnImpactRing(t.touch.position,t.touch.goldBonus?16769126:s?16749099:6547134,!1,t.touch.goldBonus?3.2:2.3,.28,.72),s&&t.touch.grade!=="bad"){const r=t.touch.power??t.intensity??.5;this.shakeIntensity=(.12+r*.42)*(t.touch.goldBonus?1.35:1),this.shakeTimer=.26}}else if(t.type==="dive"&&t.position)this.spawnBurst({x:t.position.x,y:.14,z:t.position.z},15979941,11,3.6,"sand"),this.spawnImpactRing({x:t.position.x,y:.02,z:t.position.z},15979941,!0,2.2,.34,.5);else if(t.type==="ground_bounce"&&t.position)this.spawnBurst({x:t.position.x,y:.1,z:t.position.z},15780237,9,2.9,"sand"),this.spawnImpactRing({x:t.position.x,y:.02,z:t.position.z},16774102,!0,2.4,.36,.6);else if(t.type==="net_hit")this.mapInstance.triggerNetRipple?.(t.position?.x??0,t.intensity??1);else if(t.type==="point"&&(this.crowdExcitement=1,t.point?.winner)){const i=t.point.winner;this.spawnPointConfetti(i);for(const[s,o]of this.playerMeshes)this.playerTeams.get(s)===i&&o.triggerCelebration(1.45)}}setLocalAppearance(e){this.localAppearance={...e},this.previewMesh&&this.previewMesh.applyAppearance(this.localAppearance);const t=this.playerMeshes.get(this.localPlayerIdLast);t&&t.applyAppearance(this.localAppearance)}setPreviewLayerVisibility(e){this.ensurePreviewMesh().setLayerVisibility(e)}resetPreviewLayers(){if(!this.previewMesh)return;const e={};for(const t of Ls)e[t]=!0;this.previewMesh.setLayerVisibility(e)}ensurePreviewMesh(){if(!this.previewMesh){const e={id:"preview-local",name:"Preview",team:"A",slotIndex:0,controller:"local",position:{x:0,y:0,z:4.8},velocity:{x:0,y:0,z:0},facingYaw:0,isGrounded:!0,diveTimer:0,diveRecoveryTimer:0,diveCooldownTimer:0,diveDirX:0,diveDirZ:-1,touchCooldown:0,primaryBufferTimer:0,secondaryBufferTimer:0,setCharging:!1,setCharge:0,setChargeDir:1,releasedSetPower:.45,setAimTarget:{x:0,y:.04,z:1.35},lastAction:"none",actionAnimTimer:0,isBlocking:!1,isFrontRow:!0,carryContactTimer:0,aiRole:"Local",aiState:"idle",aiTargetX:0,aiTargetZ:4.8};this.previewMesh=new _d(e,!0,this.localAppearance,!1),this.previewMesh.root.position.set(0,0,4.8),this.scene.add(this.previewMesh.root)}return this.previewMesh}renderMenuBackdrop(e,t=!1){this.elapsedMenuSec+=e,this.mapInstance.update(this.elapsedMenuSec,.12),this.ballVisual.group.visible=!1;for(const o of this.playerMeshes.values())o.root.visible=!1;if(t){const o=this.ensurePreviewMesh();o.root.visible=!0,o.root.position.set(-1.35,0,4.8),o.syncShowcase(e,.35+Math.sin(this.elapsedMenuSec*.55)*.2);const r=new L(-.25,1.55,8.9),a=new L(-.35,1.05,4.8),c=1-Math.exp(-5*Math.max(.001,e));this.camPos.lerp(r,c),this.camLookAt.lerp(a,c),Math.abs(this.currentFov-44)>.1&&(this.currentFov+=(44-this.currentFov)*c,this.camera.fov=this.currentFov,this.camera.updateProjectionMatrix()),this.camera.position.copy(this.camPos),this.camera.lookAt(this.camLookAt),this.renderer.render(this.scene,this.camera);return}this.previewMesh&&(this.previewMesh.root.visible=!1);const i=this.elapsedMenuSec*.14,s=17.5;Math.abs(this.currentFov-I.camera.fov)>.1&&(this.currentFov=I.camera.fov,this.camera.fov=this.currentFov,this.camera.updateProjectionMatrix()),this.camera.position.set(Math.sin(i)*s,6.4+Math.sin(this.elapsedMenuSec*.4)*.6,Math.cos(i)*s),this.camera.lookAt(0,1.8,0),this.renderer.render(this.scene,this.camera)}renderCustomizerPreview(e,t,i){this.elapsedMenuSec+=e,this.mapInstance.update(this.elapsedMenuSec,.08),this.ballVisual.group.visible=!1;for(const u of this.playerMeshes.values())u.root.visible=!1;const s=this.ensurePreviewMesh();s.root.visible=!0,s.root.position.set(0,0,4.8),s.syncShowcase(e,t);const o=i==="head",r=o?new L(.55,1.66,6.55):new L(.95,1.38,8.25),a=o?new L(.45,1.56,4.8):new L(.75,.96,4.8),c=o?36:40,l=1-Math.exp(-8*Math.max(.001,e));this.camPos.lerp(r,l),this.camLookAt.lerp(a,l),Math.abs(this.currentFov-c)>.05&&(this.currentFov+=(c-this.currentFov)*l,this.camera.fov=this.currentFov,this.camera.updateProjectionMatrix()),this.camera.position.copy(this.camPos),this.camera.lookAt(this.camLookAt),this.renderer.render(this.scene,this.camera)}projectPointerToCourtAim(e,t,i,s,o=!1){const r=I.court,a=I.touch.set,c=I.serve,l=i===1?-1:1;this.camera.updateMatrixWorld(),this.rayNdc.set(e,t),this.raycaster.setFromCamera(this.rayNdc,this.camera);const u=this.raycaster.ray;let d=0,h=r.halfLength*.65,f=o?c.tossMinZFromNet:a.minNetZ,p=l*5;const y=u.intersectPlane(this.groundPlane,this.rayHit),g=1.35,_=r.halfLength+1.4,b=r.serveLineZ+r.serveZoneDepth;if(y&&u.direction.y<-.02){d=this.rayHit.x,p=this.rayHit.z;const O=this.rayHit.z*l,W=this.rayHit.z*i;O>=0?(h=Math.max(1.8,Math.min(_,O)),f=o?c.tossMinZFromNet:a.minNetZ):(h=1.8,f=o?Math.max(c.tossMinZFromNet,Math.min(b,W)):Math.max(a.minNetZ,Math.min(a.maxOwnZ,W)))}else{const O=new oi(new L(0,0,-l),_);u.intersectPlane(O,this.rayHit)?d=this.rayHit.x:d=e*i*(r.halfWidth+g)*1.4,h=_,p=l*_,f=o?c.tossMinZFromNet:a.minNetZ}const v=r.halfWidth+g,w=d/v*i*s,x=Math.max(-1,Math.min(1,w)),A=(Math.max(0,Math.min(1,(h-1.8)/(_-1.8)))*2-1)*(.75+s*.25),S=Math.max(-1,Math.min(1,A)),M=o?r.halfWidth+r.serveZoneExtraX:r.halfWidth-.4,R=o?Math.max(-1,Math.min(1,d/M*i)):Math.max(-1,Math.min(1,d/M*i*s)),N=o?Math.max(0,Math.min(1,(f-c.tossMinZFromNet)/(b-c.tossMinZFromNet))):Math.max(0,Math.min(1,(f-a.minNetZ)/(a.maxOwnZ-a.minNetZ))),k=o?Math.max(v,M):v,V=o?b:_,$=Math.max(-k,Math.min(k,d)),z=Math.max(-V,Math.min(V,p));return{aimX:x,aimDepth:S,setTargetX:R,setTargetZ:N,cursorWorldX:$,cursorWorldZ:z}}snapCameraToPlayer(e,t){const i=I.camera,s=e.players.find(c=>c.id===t)??e.players[0],o=e.teamSides[s.team],r=s.position.z+o*i.followDistance,a=o===1?Math.max(r,i.minBackZ):Math.min(r,-13.2);this.camPos.set(s.position.x*.42,i.followHeight,a),this.camLookAt.set(s.position.x*.2,1.35,o*1.2),this.camera.position.copy(this.camPos),this.camera.lookAt(this.camLookAt)}renderMatch(e,t,i="A-0",s,o=1,r){const a=t*o;this.localPlayerIdLast=i,this.previewMesh&&(this.previewMesh.root.visible=!1),this.ballVisual.group.visible=!0,this.crowdExcitement=Math.max(0,this.crowdExcitement-a*.55),this.mapInstance.update(e.elapsedSec,this.crowdExcitement),this.lastTeamSides=e.teamSides;const c=new Set;for(const l of e.players){c.add(l.id),this.playerTeams.set(l.id,l.team);let u=this.playerMeshes.get(l.id);if(!u){const h=l.id===i;u=new _d(l,h,h?this.localAppearance:null,!0),this.playerMeshes.set(l.id,u),this.scene.add(u.root)}u.root.visible=!0,u.sync(l,a);const d=u.consumeGroundTransition(l.isGrounded);if(d==="jumped")this.spawnBurst({x:l.position.x,y:.08,z:l.position.z},16111264,5,2.2,"sand");else if(d==="landed")this.spawnBurst({x:l.position.x,y:.08,z:l.position.z},15912337,6,2.5,"sand");else if(l.isGrounded){const h=Math.hypot(l.velocity.x,l.velocity.z),f=Math.max(0,(this.sprintDustCooldown.get(l.id)??0)-a);h>4.2&&f<=0?(this.spawnBurst({x:l.position.x,y:.06,z:l.position.z},16112040,2,1.3,"sand"),this.sprintDustCooldown.set(l.id,.2)):this.sprintDustCooldown.set(l.id,f)}}for(const[l,u]of this.playerMeshes)c.has(l)||(this.scene.remove(u.root),u.dispose(),this.playerMeshes.delete(l),this.playerTeams.delete(l),this.sprintDustCooldown.delete(l));this.ballVisual.sync(e,a,i,r),this.debugOverlay.sync(e,s);for(let l=this.particles.length-1;l>=0;l--){const u=this.particles[l];if(u.life-=a,u.life<=0)this.scene.remove(u.mesh),u.mesh.material.dispose(),this.particles.splice(l,1);else{u.vel.y-=u.gravity*a,u.mesh.position.addScaledVector(u.vel,a),u.spin&&(u.mesh.rotation.x+=u.spin.x*a,u.mesh.rotation.y+=u.spin.y*a,u.mesh.rotation.z+=u.spin.z*a);const d=u.life/u.maxLife;u.mesh.scale.setScalar(d*u.baseScale),u.mesh.material.opacity=d}}for(let l=this.rings.length-1;l>=0;l--){const u=this.rings[l];if(u.life-=a,u.life<=0)this.scene.remove(u.mesh),u.mesh.material.dispose(),this.rings.splice(l,1);else{const d=1-u.life/u.maxLife,h=u.startScale+(u.endScale-u.startScale)*(1-(1-d)*(1-d));u.mesh.scale.setScalar(h),u.mesh.material.opacity=u.baseOpacity*(1-d)}}this.updateThirdPersonCamera(e,t,i),this.renderer.render(this.scene,this.camera)}updateThirdPersonCamera(e,t,i){const s=I.camera,o=e.players.find(V=>V.id===i)??e.players[0],r=e.teamSides[o.team],a=e.ball,c=a.prediction,l=a.inPlay&&c.willLand&&c.landingSide===r,u=l?c.landingPos.x*.55+a.position.x*.45:a.position.x,d=l?Math.max(0,Math.min(2.6,(Math.abs(c.landingPos.z)-3.5)*.42)):0,h=(e.phase==="serve_ready"||e.phase==="serve_toss")&&e.servingTeam!==o.team,f=h?1.5:0,p=o.position.x*.42+u*s.ballBiasX;let y=Math.max(-4.2,Math.min(4.2,p));const m=Math.max(s.minBackZ,Math.abs(o.position.z)+s.followDistance*.72)+d+f;let _=r*Math.min(22,m);const b=Math.min(2.2,Math.max(0,(a.position.y-3)*.28))+(l?.85:0)+(h?.6:0);let v=s.followHeight+b,w=Math.max(-3,Math.min(3,o.position.x*.22+u*.36)),x=Math.max(.95,Math.min(2.6,1.15+a.position.y*s.ballBiasY)),E;l?E=c.landingPos.z*.48+r*.6:h?E=r*.8:E=a.position.z*.24+r*.4;const A=e.spikeCharge,S=!!(A&&A.useSlowMo&&A.playerId===i),M=!!(A&&A.useSlowMo&&A.playerId!==i);let R=s.fov;S&&A?(R=s.fov-7,y=Math.max(-4,Math.min(4,o.position.x*.65+A.predictedLanding.x*.15)),_=r*Math.max(9.6,Math.abs(o.position.z)+6.8),v=s.followHeight-.65,w=o.position.x*.3+A.predictedLanding.x*.45,x=1.45,E=A.predictedLanding.z*.45):M&&A&&(y=Math.max(-4.2,Math.min(4.2,o.position.x*.4+A.predictedLanding.x*.3)),_=r*Math.min(18.5,Math.max(s.minBackZ+1.4,Math.abs(A.predictedLanding.z)+7.5)),v=s.followHeight+.9,w=o.position.x*.22+A.predictedLanding.x*.42,x=1.25,E=A.predictedLanding.z*.52+r*.4);const N=1-Math.exp(-14*Math.max(.001,t));Math.abs(this.currentFov-R)>.05&&(this.currentFov+=(R-this.currentFov)*N,this.camera.fov=this.currentFov,this.camera.updateProjectionMatrix());const k=1-Math.exp(-(S?10:s.smoothSpeed)*Math.max(.001,t));if(this.camPos.x+=(y-this.camPos.x)*k,this.camPos.y+=(v-this.camPos.y)*k,this.camPos.z+=(_-this.camPos.z)*k,this.camLookAt.x+=(w-this.camLookAt.x)*k,this.camLookAt.y+=(x-this.camLookAt.y)*k,this.camLookAt.z+=(E-this.camLookAt.z)*k,this.shakeTimer>0){this.shakeTimer=Math.max(0,this.shakeTimer-t);const V=this.shakeTimer/.26,$=this.shakeIntensity*V,z=(Math.sin(performance.now()*.085)*.7+(Math.random()-.5)*.6)*$,O=(Math.cos(performance.now()*.11)*.7+(Math.random()-.5)*.6)*$;this.camera.position.set(this.camPos.x+z,this.camPos.y+O,this.camPos.z)}else this.camera.position.copy(this.camPos);this.camera.lookAt(this.camLookAt)}onResize=()=>{const e=this.container.clientWidth||window.innerWidth,t=Math.max(1,this.container.clientHeight||window.innerHeight);this.camera.aspect=e/t,this.camera.updateProjectionMatrix(),this.renderer.setSize(e,t)};destroy(){window.removeEventListener("resize",this.onResize),this.resetEntities(),this.previewMesh&&(this.scene.remove(this.previewMesh.root),this.previewMesh.dispose(),this.previewMesh=null),this.ballVisual.dispose(),this.mapInstance.dispose(),this.envTexture.dispose(),this.particleGeo.dispose(),this.sandPuffGeo.dispose(),this.confettiGeo.dispose(),this.impactRingGeo.dispose(),this.renderer.dispose()}}function Rs(n,e,t,i=!1){return`<svg viewBox="0 0 220 76" width="220" height="76" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="0" y="0" width="220" height="76" rx="10" fill="rgba(10, 24, 44, 0.72)"/>
    <line x1="12" y1="62" x2="208" y2="62" stroke="#f3d5a5" stroke-width="3" stroke-linecap="round"/>
    <line x1="112" y1="30" x2="112" y2="62" stroke="#ffffff" stroke-width="2.5"/>
    <line x1="108" y1="30" x2="116" y2="30" stroke="#ff6b6b" stroke-width="2.5"/>
    ${i?'<path d="M18 56 L36 56 M32 52 L37 56 L32 60" stroke="#ffd43b" stroke-width="2" fill="none" stroke-linecap="round"/>':""}
    <circle cx="${t?46:36}" cy="${t?33:45}" r="4.5" fill="#63e6be"/>
    <line x1="${t?46:36}" y1="${t?38:50}" x2="${t?46:36}" y2="${t?51:60}" stroke="#63e6be" stroke-width="3" stroke-linecap="round"/>
    <path d="${e}" stroke="${n}" stroke-width="2.8" stroke-dasharray="5 3" fill="none" stroke-linecap="round"/>
    <circle cx="${t?52:44}" cy="${t?24:43}" r="4.2" fill="#ffe066" stroke="#102033" stroke-width="1"/>
  </svg>`}const Ml=[{id:"standing",name:"Standing Serve",subtitle:"Saque em pé • Seguro e controlado",description:"Saque executado com os pés no chão, sem precisar saltar. Ideal para garantir regularidade e direcionar a bola em espaços abertos.",tip:"Segure Clique Esq / J no chão para regular a força na faixa dourada e mire com o mouse nos cantos.",accentHex:"#63e6be",illustrationSvg:Rs("#63e6be","M44 43 Q112 8 188 58",!1)},{id:"jump",name:"Jump Serve",subtitle:"Saque com salto • Maior ângulo e força",description:"Saque executado no ar após lançar a bola para cima, buscando contato mais alto, trajetória mais agressiva e maior potência.",tip:"Use Clique Dir / K para lançar a bola à sua frente, salte com Espaço e golpeie no topo do pulo com Clique Esq / J.",accentHex:"#4dabf7",illustrationSvg:Rs("#4dabf7","M52 24 Q112 12 190 59",!0)},{id:"jump_curve",name:"Jump Curve Serve",subtitle:"Saque viagem com curva lateral",description:"Saque com salto que permite direcionar a trajetória em arco para a esquerda ou direita, dificultando a leitura da recepção.",tip:"Lance ligeiramente deslocado lateralmente com o mouse e mire nas linhas laterais no momento da cortada no ar.",accentHex:"#da77f2",illustrationSvg:Rs("#da77f2","M52 24 C95 6 142 36 196 58",!0)},{id:"jump_float",name:"Jump Float Serve",subtitle:"Saque flutuante com salto",description:"Saque com salto e pouca rotação, usando lançamento mais baixo/controlado para gerar queda curta e trajetória menos previsível.",tip:"Escolha um lançamento de altura baixa a média (tonalidade clara) e golpeie com controle próximo à zona central.",accentHex:"#3bc9db",illustrationSvg:Rs("#3bc9db","M52 24 Q96 18 128 24 T172 58",!0)},{id:"power",name:"Power Serve",subtitle:"Saque de alta potência",description:"Saque ofensivo que combina lançamento alto, bom posicionamento sob a bola e contato preciso no ar para maximizar a velocidade.",tip:"Carregue o lançamento até a faixa alta/vermelha com Clique Dir / K e acerte o timing PERFECT no ponto máximo do salto.",accentHex:"#ff922b",illustrationSvg:Rs("#ff922b","M52 22 L114 27 L196 59",!0)},{id:"super_power",name:"SUPER Power Serve",subtitle:"Corrida de aproximação + potência máxima",description:"Saque de potência máxima utilizando lançamento bem alto à frente, corrida de aproximação atrás da linha, salto explosivo e contato perfeito.",tip:"Posicione-se recuado na zona de saque, lance no nível máximo (vermelho intenso) próximo à linha, embale com W, salte e corte no ápice!",accentHex:"#ff4d4f",illustrationSvg:Rs("#ff4d4f","M52 20 L114 25 L202 60",!0,!0)}];function hE(n){return Ml.find(e=>e.id===n)??Ml[0]}const Wr={serve:{icon:"🏐",title:"Treinamento de Saque",short:"SAQUE",desc:"Pratique saques convencionais, lançamentos altos/baixos, localização, trajetórias e cortada de saque."},spike:{icon:"⚡",title:"Treinamento de Cortada",short:"CORTADA",desc:"Levantamento automático configurável para praticar tempo de salto, contato no ar e direção do ataque."},set:{icon:"🎯",title:"Treinamento de Levantamento",short:"LEVANTAMENTO",desc:"Pratique lançamentos em diferentes alturas, controle o local com o mouse e observe a trajetória."},receive:{icon:"🛡️",title:"Treinamento de Recepção",short:"RECEPÇÃO",desc:"Receba bolas vindas do outro lado, treine deslocamento, mergulho e controle de direção do passe."},free:{icon:"🏃",title:"Movimentação Livre",short:"LIVRE",desc:"Explore toda a quadra livremente; pegue (E), posicione e lance a bola para testar qualquer mecânica."}},dE={bump:"MANCHETE",set:"LEVANTAMENTO",spike:"CORTADA",tip:"LARGADA",block:"BLOQUEIO",serve_underhand:"SAQUE",serve_jump:"CORTADA DE SAQUE"},fE={teamFormat:3,difficulty:"medium",pointsPerSet:15,bestOf:3,switchSides:!0,isPublic:!0,fillWithBots:!0};class pE{root;actions;screen="welcome";playerName="";clientId="";settings;setupConfig;returnFromSettings="menu";connectionStatus="disconnected";onlineError=null;roomState=null;chatMessages=[];isOnlineMatch=!1;isTrainingMode=!1;localPlayerId="A-0";showGhost=!0;netNoticeText=null;netNoticeTimer=0;trainingConfig=Xi("serve");trainingStatus={activity:"serve",attempts:0,holdingBall:!0,lastShotSummary:null};trainingMenuTab=null;selectedServeGuideStyle=null;savedAppearance;draftAppearance;customizeTab="appearance";customizerYaw=.25;customizerFocus="full";customizerSavedNotice=!1;customizerLayers={body:!0,face:!0,hair:!0,top:!0,bottom:!0,shoes:!0,accessories:!0};hudRefs=null;lastShownTouchTick=-1;lastServeHintPhase=null;timingHideTimer=0;constructor(e,t,i,s,o,r){this.root=e,this.playerName=t,this.clientId=i,this.settings={...s},this.savedAppearance={...o},this.draftAppearance={...o},this.actions=r,this.setupConfig={playerName:t||"Jogador",teamFormat:I.rules.defaultTeamSize,difficulty:"medium",pointsPerSet:I.rules.defaultPointsPerSet,bestOf:I.rules.defaultBestOf,switchSides:!0}}getScreen(){return this.screen}setMatchContext(e,t,i=!1){this.isOnlineMatch=e,this.localPlayerId=t,this.isTrainingMode=i,this.trainingMenuTab=null}setTrainingState(e,t){this.trainingConfig={...e},this.trainingStatus={...t},this.refreshTrainingTopBar(),this.trainingMenuTab&&this.renderTrainingModal()}isTrainingMenuOpen(){return this.trainingMenuTab!==null}toggleTrainingMenu(e){this.trainingMenuTab=e,this.renderTrainingModal()}getCustomizerCameraState(){return{yaw:this.customizerYaw,focus:this.customizerFocus}}closeTrainingMenu(){this.trainingMenuTab=null,this.renderTrainingModal()}setConnectionStatus(e){this.connectionStatus=e,this.screen==="online_menu"?this.renderOnlineMenu():this.screen==="lobby"&&this.renderLobby()}setOnlineError(e){this.onlineError=e,this.screen==="online_menu"?this.renderOnlineMenu():this.screen==="lobby"&&this.renderLobby()}setRoomState(e){if(this.roomState=e,this.onlineError=null,e===null){this.chatMessages=[];return}if(this.screen==="lobby")this.renderLobby();else if(this.screen==="end"&&this.isOnlineMatch){const t=document.getElementById("btn-end-rematch");if(t){const i=e.slots.filter(o=>!o.isBot&&o.connected).length,s=e.rematchVotes.includes(this.clientId);t.textContent=s?`Aguardando Revanche (${e.rematchVotes.length}/${i})`:`Pedir Revanche (${e.rematchVotes.length}/${i})`}}}addChatMessage(e){if(this.chatMessages.push(e),this.chatMessages.length>40&&this.chatMessages.shift(),this.screen==="lobby"){const t=document.getElementById("lobby-chat-messages");if(t){const i=document.createElement("div");i.innerHTML=`<strong style="color:#63e6be;">${this.escapeHtml(e.senderName)}:</strong> ${this.escapeHtml(e.text)}`,t.appendChild(i),t.scrollTop=t.scrollHeight}}}showNetNotice(e){this.netNoticeText=e,this.netNoticeTimer=3.2}setShowGhost(e){this.showGhost=e}setScreen(e,t){switch(this.screen=e,document.getElementById("app")?.setAttribute("data-screen",e),this.hudRefs=null,e){case"welcome":this.renderWelcome();break;case"menu":this.renderMainMenu();break;case"customize":this.renderCustomize();break;case"setup":this.renderMatchSetup();break;case"online_menu":this.renderOnlineMenu();break;case"lobby":this.renderLobby();break;case"controls":this.renderControls();break;case"settings":this.renderSettings();break;case"playing":this.renderPlayingHUD(t);break;case"paused":this.renderPlayingHUD(t),this.appendPauseModal();break;case"end":t&&this.renderEndScreen(t);break}}renderWelcome(){this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card">
          <div class="brand-badge">☀️ Vôlei de Praia Arcade 3D</div>
          <h1 class="title-xl">Volley With Your Friends</h1>
          <p class="subtitle">
            Partidas rápidas com foco em recepção, levantamento, cortada e timing — offline contra bots ou online com amigos.
          </p>
          <form id="welcome-form">
            <div class="field-group">
              <label class="field-label" for="player-name-input">Seu nome na quadra</label>
              <input
                id="player-name-input"
                class="text-input"
                type="text"
                maxlength="16"
                placeholder="Ex.: Matheus"
                value="${this.escapeHtml(this.playerName)}"
                required
              />
            </div>
            <button type="submit" class="btn btn-primary" id="btn-enter-menu">
              Entrar na Praia →
            </button>
          </form>
        </div>
      </div>
    `;const e=document.getElementById("player-name-input"),t=document.getElementById("welcome-form");e.focus(),e.select(),t.addEventListener("submit",i=>{i.preventDefault();const s=e.value.trim();if(!s){e.focus();return}this.actions.onUiClick(),this.playerName=s,this.setupConfig.playerName=s,this.actions.onSavePlayerName(s),this.setScreen("menu")})}renderMainMenu(){this.root.innerHTML=`
      <div class="screen-overlay menu-split-overlay">
        <div class="card menu-right-card">
          <div class="brand-badge">🏐 Praia do Sol • Arcade 3D</div>
          <h1 class="title-xl">Volley With Your Friends</h1>
          <div class="player-chip">
            <div>
              <div style="font-size:11px;color:#b8c7d9;text-transform:uppercase;font-weight:700;">Jogador</div>
              <div class="player-chip-name">${this.escapeHtml(this.playerName)}</div>
            </div>
            <button class="btn btn-ghost" id="btn-change-name">Trocar nome</button>
          </div>
          <div class="btn-stack">
            <button class="btn btn-primary" id="btn-play-online">🌐 Jogar Online</button>
            <button class="btn btn-teal" id="btn-play-bots">🤖 Jogar contra Bots</button>
            <button class="btn btn-training" id="btn-play-training">🎯 Modo Treinamento</button>
            <button class="btn btn-customize" id="btn-customize-char">🎨 Personalizar Personagem</button>
            <button class="btn btn-secondary" id="btn-controls">Controles</button>
            <button class="btn btn-secondary" id="btn-settings">Configurações</button>
          </div>
        </div>
      </div>
    `,document.getElementById("btn-play-online")?.addEventListener("click",()=>{this.actions.onUiClick(),this.onlineError=null,this.actions.onEnterOnlineMenu()}),document.getElementById("btn-play-bots")?.addEventListener("click",()=>{this.actions.onUiClick(),this.setScreen("setup")}),document.getElementById("btn-play-training")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onStartTraining("serve")}),document.getElementById("btn-customize-char")?.addEventListener("click",()=>{this.actions.onUiClick(),this.draftAppearance={...this.savedAppearance},this.customizeTab="appearance",this.customizerYaw=.25,this.customizerFocus="head",this.customizerSavedNotice=!1;for(const e of Ls)this.customizerLayers[e]=!0;this.actions.onSetCustomizerLayers({...this.customizerLayers}),this.actions.onPreviewAppearance(this.draftAppearance),this.setScreen("customize")}),document.getElementById("btn-controls")?.addEventListener("click",()=>{this.actions.onUiClick(),this.setScreen("controls")}),document.getElementById("btn-settings")?.addEventListener("click",()=>{this.actions.onUiClick(),this.returnFromSettings="menu",this.setScreen("settings")}),document.getElementById("btn-change-name")?.addEventListener("click",()=>{this.actions.onUiClick(),this.setScreen("welcome")})}renderOnlineMenu(){const e={connected:"Conectado ao servidor",connecting:"Conectando…",reconnecting:"Reconectando…",disconnected:"Desconectado"},t=this.connectionStatus==="connected";this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card card-wide">
          <div class="lobby-header">
            <div>
              <div class="brand-badge">🌐 Multiplayer Online</div>
              <h2 class="title-lg">Jogar Online</h2>
            </div>
            <span class="status-pill">
              <span class="status-dot ${this.connectionStatus}"></span>
              ${e[this.connectionStatus]}
            </span>
          </div>

          ${this.onlineError?`<div class="error-banner">${this.escapeHtml(this.onlineError)}</div>`:""}

          <div class="btn-stack" style="margin-bottom:20px;">
            <button class="btn btn-primary" id="btn-quick-match" ${t?"":'disabled style="opacity:0.55;cursor:not-allowed;"'}>
              ⚡ Partida Rápida
            </button>
            <button class="btn btn-teal" id="btn-create-room" ${t?"":'disabled style="opacity:0.55;cursor:not-allowed;"'}>
              ➕ Criar Nova Sala
            </button>
          </div>

          <div class="field-group">
            <label class="field-label" for="room-code-input">Entrar com código da sala (5 letras/números)</label>
            <form id="join-code-form" class="code-input-row">
              <input
                id="room-code-input"
                class="text-input code-input"
                type="text"
                maxlength="5"
                placeholder="K7Q2M"
                autocomplete="off"
              />
              <button type="submit" class="btn btn-secondary" style="width:auto;min-width:130px;" ${t?"":'disabled style="opacity:0.55;cursor:not-allowed;"'}>
                Entrar
              </button>
            </form>
          </div>

          <div class="btn-row">
            <button type="button" class="btn btn-ghost" id="btn-online-back">← Voltar ao Menu</button>
          </div>
        </div>
      </div>
    `,document.getElementById("btn-quick-match")?.addEventListener("click",()=>{t&&(this.actions.onUiClick(),this.onlineError=null,this.actions.onQuickMatch())}),document.getElementById("btn-create-room")?.addEventListener("click",()=>{t&&(this.actions.onUiClick(),this.onlineError=null,this.actions.onCreateRoom({...fE}))}),document.getElementById("join-code-form")?.addEventListener("submit",i=>{if(i.preventDefault(),!t)return;const o=document.getElementById("room-code-input").value.trim().toUpperCase();if(o.length<4){this.setOnlineError("Digite o código de 5 caracteres da sala.");return}this.actions.onUiClick(),this.onlineError=null,this.actions.onJoinRoom(o)}),document.getElementById("btn-online-back")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onLeaveOnlineMenu()})}renderLobby(){const e=this.roomState;if(!e){this.renderOnlineMenu();return}const t=e.hostId===this.clientId,s=e.slots.find(f=>f.clientId===this.clientId)?.ready??!1,o=e.slots.filter(f=>!f.isBot&&f.clientId&&f.connected),r=o.length>0&&o.every(f=>f.ready),a=e.config.fillWithBots||o.length>=e.config.teamFormat*2,c=t&&r&&a,l=f=>e.slots.filter(y=>y.team===f).map(y=>{const g=y.clientId===this.clientId,m=y.clientId===e.hostId,_=!y.clientId;return`
            <div class="${g?"slot-card slot-me":_?"slot-card slot-open":"slot-card"}" ${_?`data-choose-team="${f}" data-choose-slot="${y.slotIndex}" title="Clique para ocupar esta posição"`:""}>
              <div>
                <strong>${this.escapeHtml(y.name)}</strong>
                ${g?' <span style="color:#63e6be;font-size:11px;">(Você)</span>':""}
                ${m?' <span title="Host">👑</span>':""}
              </div>
              <div class="slot-badges">
                ${y.clientId?`<span style="color:#b8c7d9;">${y.rttMs}ms</span>
                       <span class="${y.ready?"badge-ready":"badge-wait"}">${y.ready?"Pronto":"Aguardando"}</span>`:`<span class="badge-bot">${e.config.fillWithBots?"Bot":"Livre • Entrar"}</span>`}
              </div>
            </div>
          `}).join(""),u=e.config,d=t?"":'disabled style="opacity:0.65;cursor:not-allowed;"',h=this.chatMessages.map(f=>`<div><strong style="color:#63e6be;">${this.escapeHtml(f.senderName)}:</strong> ${this.escapeHtml(f.text)}</div>`).join("");this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card card-lobby">
          <div class="lobby-header">
            <div>
              <div class="brand-badge">🏐 Lobby Online ${u.isPublic?"• Pública":"• Privada"}</div>
              <div class="room-code-box">
                <span style="font-size:11px;font-weight:800;color:#b8c7d9;">CÓDIGO</span>
                <span class="room-code-val" id="lobby-room-code">${this.escapeHtml(e.code)}</span>
                <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px;" id="btn-copy-code">Copiar</button>
              </div>
            </div>
            <span class="status-pill">
              <span class="status-dot ${this.connectionStatus}"></span>
              ${this.connectionStatus==="connected"?"Online":"Reconectando…"}
            </span>
          </div>

          ${this.onlineError?`<div class="error-banner">${this.escapeHtml(this.onlineError)}</div>`:""}

          <div class="lobby-teams">
            <div class="team-panel">
              <div class="team-panel-title team-a-color">Time A (Praia)</div>
              <div class="slot-list">${l("A")}</div>
            </div>
            <div class="team-panel">
              <div class="team-panel-title team-b-color">Time B (Sol)</div>
              <div class="slot-list">${l("B")}</div>
            </div>
          </div>

          <div class="lobby-config-grid">
            <div>
              <div class="field-label" style="margin-bottom:4px;">Formato</div>
              <div class="pill-group">
                ${[1,2,3,4].map(f=>`<button type="button" class="pill-btn ${u.teamFormat===f?"active":""}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-format="${f}" ${d}>${f}v${f}</button>`).join("")}
              </div>
            </div>
            <div>
              <div class="field-label" style="margin-bottom:4px;">Pontos / Sets</div>
              <div class="pill-group">
                <button type="button" class="pill-btn ${u.pointsPerSet===15?"active":""}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-pts="15" ${d}>15</button>
                <button type="button" class="pill-btn ${u.pointsPerSet===25?"active":""}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-pts="25" ${d}>25</button>
                <button type="button" class="pill-btn ${u.bestOf===1?"active":""}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-sets="1" ${d}>Md1</button>
                <button type="button" class="pill-btn ${u.bestOf===3?"active":""}" style="min-width:44px;padding:6px 4px;font-size:12px;" data-lcfg-sets="3" ${d}>Md3</button>
              </div>
            </div>
            <div>
              <div class="field-label" style="margin-bottom:4px;">Bots</div>
              <div class="pill-group">
                <button type="button" class="pill-btn ${u.difficulty==="easy"?"active":""}" style="min-width:48px;padding:6px 4px;font-size:12px;" data-lcfg-diff="easy" ${d}>Fácil</button>
                <button type="button" class="pill-btn ${u.difficulty==="medium"?"active":""}" style="min-width:48px;padding:6px 4px;font-size:12px;" data-lcfg-diff="medium" ${d}>Médio</button>
                <button type="button" class="pill-btn ${u.difficulty==="hard"?"active":""}" style="min-width:48px;padding:6px 4px;font-size:12px;" data-lcfg-diff="hard" ${d}>Difícil</button>
              </div>
            </div>
            <div>
              <div class="field-label" style="margin-bottom:4px;">Opções da Sala</div>
              <div class="pill-group">
                <button type="button" class="pill-btn ${u.fillWithBots?"active":""}" style="min-width:64px;padding:6px 6px;font-size:11px;" id="btn-toggle-bots" ${d}>
                  ${u.fillWithBots?"🤖 +Bots":"Sem Bots"}
                </button>
                <button type="button" class="pill-btn ${u.isPublic?"active":""}" style="min-width:64px;padding:6px 6px;font-size:11px;" id="btn-toggle-public" ${d}>
                  ${u.isPublic?"Pública":"Privada"}
                </button>
              </div>
            </div>
          </div>

          <div class="lobby-chat">
            <div class="lobby-chat-messages" id="lobby-chat-messages">
              ${h||'<div style="color:#869ab0;">Chat do lobby — clique em um slot vazio para trocar de time!</div>'}
            </div>
            <form id="lobby-chat-form" class="lobby-chat-form">
              <input id="lobby-chat-input" class="lobby-chat-input" type="text" maxlength="120" placeholder="Enviar mensagem..." />
              <button type="submit" class="btn btn-secondary" style="width:auto;padding:7px 14px;font-size:13px;">Enviar</button>
            </form>
          </div>

          <div class="btn-row" style="margin-top:8px;">
            <button type="button" class="btn btn-ghost" id="btn-lobby-leave">Sair</button>
            <button type="button" class="btn ${s?"btn-secondary":"btn-teal"}" style="flex:1;" id="btn-lobby-ready">
              ${s?"✓ Pronto (Cancelar)":"Marcar Pronto"}
            </button>
            ${t?`<button type="button" class="btn btn-primary" style="flex:1;${c?"":"opacity:0.5;cursor:not-allowed;"}" id="btn-lobby-start" ${c?"":"disabled"}>
                     Iniciar Partida 🏐
                   </button>`:""}
          </div>
        </div>
      </div>
    `,document.getElementById("btn-copy-code")?.addEventListener("click",()=>{navigator.clipboard?.writeText(e.code).catch(()=>{});const f=document.getElementById("btn-copy-code");f&&(f.textContent="Copiado!")}),this.root.querySelectorAll("[data-choose-team]").forEach(f=>{f.addEventListener("click",()=>{const p=f.dataset.chooseTeam,y=Number(f.dataset.chooseSlot);this.actions.onUiClick(),this.actions.onChooseSlot(p,y)})}),t&&(this.root.querySelectorAll("[data-lcfg-format]").forEach(f=>{f.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onUpdateRoomConfig({...u,teamFormat:Number(f.dataset.lcfgFormat)})})}),this.root.querySelectorAll("[data-lcfg-pts]").forEach(f=>{f.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onUpdateRoomConfig({...u,pointsPerSet:Number(f.dataset.lcfgPts)})})}),this.root.querySelectorAll("[data-lcfg-sets]").forEach(f=>{f.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onUpdateRoomConfig({...u,bestOf:Number(f.dataset.lcfgSets)})})}),this.root.querySelectorAll("[data-lcfg-diff]").forEach(f=>{f.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onUpdateRoomConfig({...u,difficulty:f.dataset.lcfgDiff})})}),document.getElementById("btn-toggle-bots")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onUpdateRoomConfig({...u,fillWithBots:!u.fillWithBots})}),document.getElementById("btn-toggle-public")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onUpdateRoomConfig({...u,isPublic:!u.isPublic})}),document.getElementById("btn-lobby-start")?.addEventListener("click",()=>{c&&(this.actions.onUiClick(),this.actions.onStartOnlineMatch())})),document.getElementById("btn-lobby-ready")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onSetReady(!s)}),document.getElementById("btn-lobby-leave")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onLeaveRoom()}),document.getElementById("lobby-chat-form")?.addEventListener("submit",f=>{f.preventDefault();const p=document.getElementById("lobby-chat-input"),y=p.value.trim();y&&(this.actions.onSendChat(y),p.value="")})}renderMatchSetup(){const e=this.setupConfig,t=r=>`<button type="button" class="pill-btn ${e.teamFormat===r?"active":""}" data-format="${r}">${r}v${r}</button>`,i=(r,a)=>`<button type="button" class="pill-btn ${e.difficulty===r?"active":""}" data-diff="${r}">${a}</button>`,s=r=>`<button type="button" class="pill-btn ${e.pointsPerSet===r?"active":""}" data-pts="${r}">${r} pts</button>`,o=(r,a)=>`<button type="button" class="pill-btn ${e.bestOf===r?"active":""}" data-best="${r}">${a}</button>`;this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card card-wide">
          <div class="brand-badge">⚙️ Configurar Partida Offline</div>
          <h2 class="title-lg">Partida contra Bots</h2>
          <p class="subtitle">Seus companheiros de time também são bots e seguem as mesmas regras físicas.</p>

          <div class="field-group">
            <div class="field-label">Formato da Quadra</div>
            <div class="pill-group">
              ${t(1)}${t(2)}${t(3)}${t(4)}
            </div>
          </div>

          <div class="field-group">
            <div class="field-label">Dificuldade dos Bots</div>
            <div class="pill-group">
              ${i("easy","Fácil")}
              ${i("medium","Médio")}
              ${i("hard","Difícil")}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="field-group">
              <div class="field-label">Pontos por Set</div>
              <div class="pill-group">
                ${s(15)}${s(25)}
              </div>
            </div>
            <div class="field-group">
              <div class="field-label">Sets</div>
              <div class="pill-group">
                ${o(1,"Melhor de 1")}
                ${o(3,"Melhor de 3")}
              </div>
            </div>
          </div>

          <div class="field-group">
            <div class="field-label">Troca de lado entre sets</div>
            <div class="pill-group">
              <button type="button" class="pill-btn ${e.switchSides?"active":""}" data-switch="true">Ativada</button>
              <button type="button" class="pill-btn ${e.switchSides?"":"active"}" data-switch="false">Desativada</button>
            </div>
          </div>

          <div class="btn-row">
            <button type="button" class="btn btn-secondary" style="flex:0.45;" id="btn-setup-back">Voltar</button>
            <button type="button" class="btn btn-primary" style="flex:1;" id="btn-start-match">Iniciar Partida 🏐</button>
          </div>
        </div>
      </div>
    `,this.root.querySelectorAll("[data-format]").forEach(r=>{r.addEventListener("click",()=>{this.actions.onUiClick(),this.setupConfig.teamFormat=Number(r.dataset.format),this.renderMatchSetup()})}),this.root.querySelectorAll("[data-diff]").forEach(r=>{r.addEventListener("click",()=>{this.actions.onUiClick(),this.setupConfig.difficulty=r.dataset.diff,this.renderMatchSetup()})}),this.root.querySelectorAll("[data-pts]").forEach(r=>{r.addEventListener("click",()=>{this.actions.onUiClick(),this.setupConfig.pointsPerSet=Number(r.dataset.pts),this.renderMatchSetup()})}),this.root.querySelectorAll("[data-best]").forEach(r=>{r.addEventListener("click",()=>{this.actions.onUiClick(),this.setupConfig.bestOf=Number(r.dataset.best),this.renderMatchSetup()})}),this.root.querySelectorAll("[data-switch]").forEach(r=>{r.addEventListener("click",()=>{this.actions.onUiClick(),this.setupConfig.switchSides=r.dataset.switch==="true",this.renderMatchSetup()})}),document.getElementById("btn-setup-back")?.addEventListener("click",()=>{this.actions.onUiClick(),this.setScreen("menu")}),document.getElementById("btn-start-match")?.addEventListener("click",()=>{this.actions.onUiClick(),this.setupConfig.playerName=this.playerName||"Jogador",this.actions.onStartMatch({...this.setupConfig})})}renderControls(){this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card card-wide">
          <div class="brand-badge">🎮 Guia Rápido</div>
          <h2 class="title-lg">Controles & Mecânicas</h2>

          <div class="controls-section-title">Movimento & Toques</div>
          <div class="controls-list">
            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Mover na quadra</div>
                <div class="control-desc">Correr e se posicionar sob a bola</div>
              </div>
              <div class="control-keys">
                <span class="kbd">W</span><span class="kbd">A</span><span class="kbd">S</span><span class="kbd">D</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Pular / Bloquear</div>
                <div class="control-desc">Apenas salta (não lança a bola no saque) • Perto da rede: bloqueio</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Espaço</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Toque Principal (Manchete / Cortada)</div>
                <div class="control-desc">Manchete (1º), Levantamento (2º) ou Cortada no ar</div>
              </div>
              <div class="control-keys">
                <span class="kbd">🖱️ Clique Esq</span>
                <span class="key-sep">ou</span>
                <span class="kbd">J</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Levantamento (Força + Mira) / Largada</div>
                <div class="control-desc">No chão: segure para carregar a barra de força e mire na sua quadra com o mouse • No ar: largada</div>
              </div>
              <div class="control-keys">
                <span class="kbd">🖱️ Clique Dir</span>
                <span class="key-sep">ou</span>
                <span class="kbd">K</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Mergulho (Dive)</div>
                <div class="control-desc">Salva bolas distantes com recuperação no chão</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Shift</span>
                <span class="key-sep">+</span>
                <span class="kbd">WASD</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Mirar</div>
                <div class="control-desc">Define a direção do saque, cortada e largada</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Mouse</span>
              </div>
            </div>
          </div>

          <div class="controls-section-title">Saque & Atalhos</div>
          <div class="controls-list">
            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Saque: Lançamento Vertical & Cortada</div>
                <div class="control-desc">Segure Clique Dir / K para escolher altura (cor da bola) e local com o mouse; pule e use Clique Esq / J no ar para Cortada de Saque • No chão: segure Clique Esq / J para Saque Simples</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Clique Dir / K</span>
                <span class="key-sep">→</span>
                <span class="kbd">Espaço</span>
                <span class="key-sep">+</span>
                <span class="kbd">Clique Esq / J</span>
              </div>
            </div>

            <div class="control-row">
              <div class="control-info">
                <div class="control-action">Pausa e Ferramentas de Teste</div>
                <div class="control-desc">Pausar • Debug 3D/Rede • Reiniciar Rally (offline) • Câmera Lenta (offline)</div>
              </div>
              <div class="control-keys">
                <span class="kbd">Esc</span>
                <span class="kbd">F1</span>
                <span class="kbd">R</span>
                <span class="kbd">T</span>
              </div>
            </div>
          </div>

          <div class="tip-box">
            <ul class="tip-list">
              <li>🎯 <strong>Timing & 3 Toques:</strong> recepção → levantamento → cortada no ar (bloqueio não conta; toque simultâneo do mesmo time conta 2 toques; 1º toque defensivo rápido permite toque múltiplo sem reter a bola).</li>
              <li>📏 <strong>Saque Oficial:</strong> 8s após o apito, apenas 1 lançamento, sem pisar na linha de fundo no salto/golpe e sem barreira. Tocar na borda superior da rede no saque e passar segue o jogo!</li>
              <li>🛡️ <strong>Rede & Bloqueio:</strong> proibido bloquear ou atacar saque adversário na zona de frente acima da rede; apenas jogadores da <strong>Linha de Frente</strong> podem bloquear acima da rede, e sem invadir antes do ataque. Antenas, postes e arquibancada = FORA.</li>
            </ul>
          </div>

          <div class="btn-row">
            <button class="btn btn-primary" id="btn-controls-back">Voltar ao Menu</button>
          </div>
        </div>
      </div>
    `,document.getElementById("btn-controls-back")?.addEventListener("click",()=>{this.actions.onUiClick(),this.setScreen("menu")})}renderSettings(){const e=this.settings,t=(o,r)=>`<button type="button" class="pill-btn ${e.quality===o?"active":""}" data-quality="${o}">${r}</button>`;this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card">
          <div class="brand-badge">🔧 Ajustes</div>
          <h2 class="title-lg">Configurações</h2>
          <p class="subtitle">Suas preferências são salvas automaticamente neste navegador.</p>

          <div class="field-group">
            <div class="field-label">
              <span>Volume dos Efeitos</span>
              <span id="val-volume">${Math.round(e.volume*100)}%</span>
            </div>
            <input type="range" id="input-volume" class="range-input" min="0" max="1" step="0.05" value="${e.volume}" />
          </div>

          <div class="field-group">
            <div class="field-label">
              <span>Sensibilidade da Mira (Mouse)</span>
              <span id="val-sens">${e.sensitivity.toFixed(2)}x</span>
            </div>
            <input type="range" id="input-sens" class="range-input" min="0.3" max="2.0" step="0.05" value="${e.sensitivity}" />
          </div>

          <div class="field-group">
            <div class="field-label">Qualidade Gráfica</div>
            <div class="pill-group">
              ${t("low","Baixa")}
              ${t("medium","Média")}
              ${t("high","Alta")}
            </div>
          </div>

          <div class="field-group">
            <div class="field-label">Câmera Lenta na Cortada</div>
            <div class="pill-group">
              <button type="button" class="pill-btn active" data-spikeslowmo="true">Ligada (1.0s)</button>
            </div>
          </div>

          <div class="btn-row">
            <button class="btn btn-primary" id="btn-settings-done">Salvar e Voltar</button>
          </div>
        </div>
      </div>
    `;const i=document.getElementById("input-volume"),s=document.getElementById("input-sens");i.addEventListener("input",()=>{this.settings.volume=Number(i.value);const o=document.getElementById("val-volume");o&&(o.textContent=`${Math.round(this.settings.volume*100)}%`),this.actions.onUpdateSettings({...this.settings})}),s.addEventListener("input",()=>{this.settings.sensitivity=Number(s.value);const o=document.getElementById("val-sens");o&&(o.textContent=`${this.settings.sensitivity.toFixed(2)}x`),this.actions.onUpdateSettings({...this.settings})}),this.root.querySelectorAll("[data-quality]").forEach(o=>{o.addEventListener("click",()=>{this.actions.onUiClick(),this.settings.quality=o.dataset.quality,this.actions.onUpdateSettings({...this.settings}),this.renderSettings()})}),this.root.querySelectorAll("[data-spikeslowmo]").forEach(o=>{o.addEventListener("click",()=>{this.actions.onUiClick(),this.settings.spikeSlowMo=!0,this.actions.onUpdateSettings({...this.settings})})}),document.getElementById("btn-settings-done")?.addEventListener("click",()=>{this.actions.onUiClick(),this.returnFromSettings==="paused"?this.actions.onPauseMatch():this.setScreen("menu")})}renderPlayingHUD(e){const t=this.isTrainingMode,i=Wr[this.trainingConfig.activity];this.root.innerHTML=`
      <div class="hud-layer">
        <div class="slowmo-vignette" id="hud-slowmo-vignette"></div>

        ${t?`<div class="training-top-bar" id="hud-training-bar">
                 <div class="training-status-pill">
                   <span class="training-mode-tag" id="hud-tr-activity">${i.icon} TREINO • ${i.short}</span>
                   <span class="training-summary-text" id="hud-tr-summary">Modo livre — sem pontuação, experimente à vontade</span>
                 </div>
                 <div class="training-quick-actions">
                   <button class="hud-pill-btn tr-btn-accent" id="tr-btn-menu" title="Menu de Atividades (Tab)">📋 Atividades</button>
                   <button class="hud-pill-btn tr-btn-serve" id="tr-btn-restart-serve" title="Reiniciar Saque preservando configurações (R)">🔁 Reiniciar Saque</button>
                   <button class="hud-pill-btn" id="tr-btn-restart-drill" title="Reiniciar Jogada atual (R)">↺ Reiniciar Jogada</button>
                   <button class="hud-pill-btn" id="tr-btn-free" title="Movimentação Livre">🏃 Livre</button>
                   <button class="hud-pill-btn" id="tr-btn-hold-ball" title="Pegar ou soltar bola na mão (E)">🏐 Pegar Bola (E)</button>
                   <button class="hud-pill-btn" id="tr-btn-config" title="Configurações da Atividade">⚙️ Config</button>
                   <button class="hud-pill-btn" id="tr-btn-guide" title="Guia opcional de estilos de saque">📖 Guia de Saques</button>
                   <button class="hud-pill-btn" id="hud-btn-pause" title="Pausar (Esc)">⏸️ Pausa</button>
                   <button class="hud-pill-btn tr-btn-exit" id="tr-btn-exit" title="Voltar ao Menu Principal">🚪 Sair</button>
                 </div>
               </div>
               <div class="training-guide-chip" id="hud-tr-guide-chip" style="display:none;"></div>
               <div id="hud-training-modal-host"></div>`:""}

        <div class="scoreboard" style="display:${t?"none":"flex"};">
          <div class="team-block">
            <span class="serve-dot" id="hud-serve-a"></span>
            <span class="team-label team-a-color" id="hud-name-a">${this.escapeHtml(e?.teamNames.A??"Time A")}</span>
            <span class="sets-badge" id="hud-sets-a">0</span>
            <span class="score-num team-a-color" id="hud-score-a">0</span>
          </div>
          <div class="score-divider">
            <span class="set-tag" id="hud-set-tag">SET 1</span>
            <span style="font-size:11px;color:#b8c7d9;font-weight:700;">${e?.config.teamFormat??3}v${e?.config.teamFormat??3}</span>
          </div>
          <div class="team-block">
            <span class="score-num team-b-color" id="hud-score-b">0</span>
            <span class="sets-badge" id="hud-sets-b">0</span>
            <span class="team-label team-b-color" id="hud-name-b">${this.escapeHtml(e?.teamNames.B??"Time B")}</span>
            <span class="serve-dot off" id="hud-serve-b"></span>
          </div>
        </div>

        <div class="touch-counter" style="display:${t?"none":"flex"};">
          <span id="hud-touch-text">TOQUES 0/3</span>
          <div class="touch-pips">
            <span class="pip" id="hud-pip-0"></span>
            <span class="pip" id="hud-pip-1"></span>
            <span class="pip" id="hud-pip-2"></span>
          </div>
          <span class="row-role-badge" id="hud-row-badge" style="display:none;">🛡️ FRENTE</span>
        </div>

        <div class="hud-top-right" style="display:${t?"none":"flex"};">
          <span class="net-hud-badge" id="hud-net-badge" style="display:${this.isOnlineMatch?"inline-flex":"none"};">
            <span class="status-dot connected"></span> 0 ms
          </span>
          <span class="slowmo-badge" id="hud-slowmo" style="display:none;">⏱️ CÂMERA LENTA (T)</span>
          <button class="hud-pill-btn" id="hud-btn-debug">F1 Debug</button>
          <button class="hud-pill-btn" id="hud-btn-pause-match">Esc Pausa</button>
        </div>

        <div class="reconnect-banner" id="hud-reconnect-banner" style="display:none;">
          ⚠️ Reconectando ao servidor…
        </div>

        <div class="net-toast" id="hud-net-toast" style="display:none;"></div>

        <div class="timing-toast" id="hud-timing-toast">
          <div class="timing-grade" id="hud-timing-grade">PERFECT!</div>
          <div class="timing-sub" id="hud-timing-sub">CORTADA</div>
          <div class="timing-speed" id="hud-timing-speed" style="display:none;"></div>
        </div>

        <div class="spike-power-panel" id="hud-spike-panel" style="display:none;">
          <div class="spike-bar-vertical">
            <div class="spike-bar-fill" id="hud-spike-fill"></div>
            <div class="spike-gold-zone" id="hud-spike-gold"></div>
          </div>
          <div class="spike-bar-info">
            <div class="spike-bar-title">⚡ Força da Cortada</div>
            <div class="spike-bar-pct" id="hud-spike-pct">0%</div>
            <div class="spike-bar-speed" id="hud-spike-speed">60 km/h</div>
            <span class="spike-bar-bounds spike-bounds-in" id="hud-spike-bounds">DENTRO</span>
            <div class="spike-bar-hint">Mire com o Mouse e <strong>solte Clique Esq</strong></div>
          </div>
        </div>

        <div class="point-banner" id="hud-point-banner" style="display:none;">
          <div class="point-banner-title" id="hud-point-title">PONTO!</div>
          <div class="point-banner-detail" id="hud-point-detail"></div>
        </div>

        <div class="serve-panel" id="hud-serve-panel" style="display:none;">
          <div class="serve-header-row">
            <div class="serve-title" id="hud-serve-title">⚡ Barra de Força do Saque</div>
            <span class="serve-clock-badge" id="hud-serve-clock">⏱️ 8.0s</span>
          </div>
          <div class="serve-bar-track">
            <div class="serve-sweet-zone" id="hud-serve-sweet"></div>
            <div class="serve-bar-fill" id="hud-serve-fill"></div>
          </div>
          <div class="serve-hint" id="hud-serve-hint"></div>
        </div>

        <div class="set-power-panel" id="hud-set-panel" style="display:none;">
          <div class="set-power-header">
            <span>🎯 Força do Levantamento</span>
            <span id="hud-set-label">0% • RÁPIDA</span>
          </div>
          <div class="set-bar-track">
            <div class="set-bar-fill" id="hud-set-fill"></div>
          </div>
          <div class="set-zone-labels">
            <span>Rápida / Baixa</span>
            <span>Clássica</span>
            <span>Alta / Balão</span>
          </div>
          <div class="serve-hint-row">
            <span class="hud-key-item"><span class="hud-key-badge">🖱️ Mouse</span> Local na sua quadra</span>
            <span class="hud-key-item"><span class="hud-key-badge">Soltar Clique Dir</span> Levantar</span>
          </div>
        </div>

        <div class="debug-panel" id="hud-debug-panel" style="display:none;">
          <div class="debug-header">
            <span>DEBUG [F1] ${this.isOnlineMatch?"• ONLINE":"• OFFLINE"}</span>
            <span id="dbg-fps-badge">60 FPS</span>
          </div>
          <div id="hud-debug-body"></div>
          <div id="hud-debug-net-body"></div>
          ${this.isOnlineMatch?`<div class="debug-section">
                   <div style="color:#ffd43b;font-weight:700;">Simular Latência / Perda:</div>
                   <div class="debug-sim-row">
                     <button class="debug-btn" data-netsim="0,0">0ms / 0%</button>
                     <button class="debug-btn" data-netsim="60,1">60ms / 1%</button>
                     <button class="debug-btn" data-netsim="120,5">120ms / 5%</button>
                     <button class="debug-btn" data-netsim="220,10">220ms / 10%</button>
                   </div>
                   <div class="debug-actions">
                     <button class="debug-btn ${this.showGhost?"active":""}" id="dbg-btn-ghost">Fantasma Autoritativo</button>
                   </div>
                 </div>`:`<div class="debug-actions">
                   <button class="debug-btn" id="dbg-btn-reset">R: Reiniciar Rally</button>
                   <button class="debug-btn" id="dbg-btn-slowmo">T: Slow-Mo</button>
                 </div>`}
        </div>

        <div class="hud-footer-hint" id="hud-footer-hint">
          ${t?`<span class="hud-key-item"><span class="hud-key-badge">WASD</span> Mover</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Esq</span> Manchete / Cortada</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Dir</span> Levantar</span>
                 <span class="hud-key-item"><span class="hud-key-badge">E</span> Pegar / Soltar Bola</span>
                 <span class="hud-key-item"><span class="hud-key-badge">R</span> Reiniciar</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Tab</span> Menu Treino</span>`:`<span class="hud-key-item"><span class="hud-key-badge">WASD</span> Mover</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular / Bloquear</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Esq</span> Manchete / Cortada</span>
                 <span class="hud-key-item"><span class="hud-key-badge">🖱️ Segurar Clique Dir</span> Levantar (Força + Mira)</span>
                 <span class="hud-key-item"><span class="hud-key-badge">Shift</span> Mergulho</span>`}
        </div>
      </div>
    `,this.lastServeHintPhase=null,this.hudRefs={scoreA:document.getElementById("hud-score-a"),scoreB:document.getElementById("hud-score-b"),setsA:document.getElementById("hud-sets-a"),setsB:document.getElementById("hud-sets-b"),nameA:document.getElementById("hud-name-a"),nameB:document.getElementById("hud-name-b"),serveDotA:document.getElementById("hud-serve-a"),serveDotB:document.getElementById("hud-serve-b"),setTag:document.getElementById("hud-set-tag"),touchCountText:document.getElementById("hud-touch-text"),touchPips:[document.getElementById("hud-pip-0"),document.getElementById("hud-pip-1"),document.getElementById("hud-pip-2")],rowBadge:document.getElementById("hud-row-badge"),timingToast:document.getElementById("hud-timing-toast"),timingGrade:document.getElementById("hud-timing-grade"),timingSub:document.getElementById("hud-timing-sub"),timingSpeed:document.getElementById("hud-timing-speed"),slowMoVignette:document.getElementById("hud-slowmo-vignette"),spikePanel:document.getElementById("hud-spike-panel"),spikeFill:document.getElementById("hud-spike-fill"),spikeGoldZone:document.getElementById("hud-spike-gold"),spikePct:document.getElementById("hud-spike-pct"),spikeSpeed:document.getElementById("hud-spike-speed"),spikeBounds:document.getElementById("hud-spike-bounds"),pointBanner:document.getElementById("hud-point-banner"),pointTitle:document.getElementById("hud-point-title"),pointDetail:document.getElementById("hud-point-detail"),servePanel:document.getElementById("hud-serve-panel"),serveTitle:document.getElementById("hud-serve-title"),serveClock:document.getElementById("hud-serve-clock"),serveSweetZone:document.getElementById("hud-serve-sweet"),serveFill:document.getElementById("hud-serve-fill"),serveHint:document.getElementById("hud-serve-hint"),setPanel:document.getElementById("hud-set-panel"),setFill:document.getElementById("hud-set-fill"),setLabel:document.getElementById("hud-set-label"),footerHint:document.getElementById("hud-footer-hint"),slowMoBadge:document.getElementById("hud-slowmo"),netBadge:document.getElementById("hud-net-badge"),reconnectBanner:document.getElementById("hud-reconnect-banner"),netToast:document.getElementById("hud-net-toast"),debugPanel:document.getElementById("hud-debug-panel"),debugBody:document.getElementById("hud-debug-body"),debugNetBody:document.getElementById("hud-debug-net-body"),trainingActivityLabel:document.getElementById("hud-tr-activity"),trainingSummary:document.getElementById("hud-tr-summary"),trainingHoldBtn:document.getElementById("tr-btn-hold-ball"),trainingGuideChip:document.getElementById("hud-tr-guide-chip"),trainingModalHost:document.getElementById("hud-training-modal-host")},document.getElementById("hud-btn-pause")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onPauseMatch()}),document.getElementById("hud-btn-pause-match")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onPauseMatch()}),document.getElementById("hud-btn-debug")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onToggleDebug()}),t&&(document.getElementById("tr-btn-menu")?.addEventListener("click",()=>{this.actions.onUiClick();const s=this.trainingMenuTab==="activities"?null:"activities";this.trainingMenuTab=s,this.actions.onTrainingSetMenuOpen(s!==null),this.renderTrainingModal()}),document.getElementById("tr-btn-config")?.addEventListener("click",()=>{this.actions.onUiClick();const s=this.trainingMenuTab==="settings"?null:"settings";this.trainingMenuTab=s,this.actions.onTrainingSetMenuOpen(s!==null),this.renderTrainingModal()}),document.getElementById("tr-btn-guide")?.addEventListener("click",()=>{this.actions.onUiClick();const s=this.trainingMenuTab==="serve_guide"?null:"serve_guide";this.trainingMenuTab=s,this.actions.onTrainingSetMenuOpen(s!==null),this.renderTrainingModal()}),document.getElementById("tr-btn-restart-serve")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab=null,this.actions.onTrainingSetMenuOpen(!1),this.renderTrainingModal(),this.actions.onTrainingRestartServe()}),document.getElementById("tr-btn-restart-drill")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab=null,this.actions.onTrainingSetMenuOpen(!1),this.renderTrainingModal(),this.actions.onTrainingRestartDrill()}),document.getElementById("tr-btn-free")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab=null,this.actions.onTrainingSetMenuOpen(!1),this.renderTrainingModal(),this.actions.onTrainingEnterFree()}),document.getElementById("tr-btn-hold-ball")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onTrainingToggleBall()}),document.getElementById("tr-btn-exit")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab=null,this.actions.onQuitToMenu()}),this.refreshTrainingTopBar()),document.getElementById("dbg-btn-reset")?.addEventListener("click",()=>{this.actions.onRestartRally()}),document.getElementById("dbg-btn-slowmo")?.addEventListener("click",()=>{this.actions.onToggleSlowMo()}),document.getElementById("dbg-btn-ghost")?.addEventListener("click",s=>{this.actions.onToggleGhost(),s.currentTarget.classList.toggle("active",this.showGhost)}),this.root.querySelectorAll("[data-netsim]").forEach(s=>{s.addEventListener("click",()=>{const[o,r]=(s.dataset.netsim??"0,0").split(",").map(Number);this.actions.onSetNetSim({latencyMs:o,lossPercent:r}),this.root.querySelectorAll("[data-netsim]").forEach(a=>a.classList.remove("active")),s.classList.add("active")})})}appendPauseModal(){const e=document.createElement("div");e.className="screen-overlay",e.innerHTML=`
      <div class="card">
        <div class="brand-badge">⏸️ ${this.isTrainingMode?"Treinamento Pausado":this.isOnlineMatch?"Menu Online":"Jogo Pausado"}</div>
        <h2 class="title-lg">Pausa</h2>
        <p class="subtitle">
          ${this.isTrainingMode?"Modo Treinamento pausado. Retome, abra o menu de atividades ou ajuste as configurações.":this.isOnlineMatch?"Partida online: o servidor continua em tempo real enquanto este menu está aberto.":"Respire fundo na areia ou ajuste os controles antes de voltar ao rally."}
        </p>
        <div class="btn-stack">
          <button class="btn btn-primary" id="btn-pause-resume">${this.isTrainingMode?"Continuar Treino":"Continuar Partida"}</button>
          ${this.isTrainingMode?`<button class="btn btn-teal" id="btn-pause-training-menu">📋 Menu de Treinamento</button>
                 <button class="btn btn-secondary" id="btn-pause-rally">🔁 Reiniciar Jogada (R)</button>`:this.isOnlineMatch?"":'<button class="btn btn-teal" id="btn-pause-rally">Reiniciar Rally (R)</button>'}
          <button class="btn btn-secondary" id="btn-pause-settings">Configurações do Jogo</button>
          ${!this.isOnlineMatch&&!this.isTrainingMode?'<button class="btn btn-secondary" id="btn-pause-rematch">Reiniciar Partida</button>':""}
          <button class="btn btn-ghost" id="btn-pause-menu">${this.isOnlineMatch?"Sair da Sala":this.isTrainingMode?"Voltar ao Menu Principal":"Voltar ao Menu"}</button>
        </div>
      </div>
    `,this.root.appendChild(e),document.getElementById("btn-pause-resume")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onResumeMatch()}),document.getElementById("btn-pause-training-menu")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onResumeMatch(),this.trainingMenuTab="activities",this.actions.onTrainingSetMenuOpen(!0),this.renderTrainingModal()}),document.getElementById("btn-pause-rally")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onRestartRally(),this.actions.onResumeMatch()}),document.getElementById("btn-pause-settings")?.addEventListener("click",()=>{this.actions.onUiClick(),this.returnFromSettings="paused",this.setScreen("settings")}),document.getElementById("btn-pause-rematch")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onRematch()}),document.getElementById("btn-pause-menu")?.addEventListener("click",()=>{this.actions.onUiClick(),this.isOnlineMatch?this.actions.onLeaveRoom():this.actions.onQuitToMenu()})}renderEndScreen(e){const t=e.players.find(l=>l.id===this.localPlayerId)??e.players[0],i=e.winner===t.team,s=e.setHistory.map((l,u)=>`<span class="set-chip">Set ${u+1}: ${l.a} – ${l.b}</span>`).join(""),o=this.roomState?this.roomState.slots.filter(l=>!l.isBot&&l.connected).length:1,r=this.roomState?.rematchVotes.length??0,a=this.roomState?.rematchVotes.includes(this.clientId)??!1,c=this.isOnlineMatch?a?`Aguardando Revanche (${r}/${o})`:`Pedir Revanche (${r}/${o})`:"Jogar de Novo (Revanche)";this.root.innerHTML=`
      <div class="screen-overlay">
        <div class="card card-wide" style="text-align:center;">
          <div class="brand-badge">${i?"🏆 Vitória na Areia!":"🏐 Fim de Partida"}</div>
          <h1 class="title-xl">${i?"VOCÊ VENCEU!":"DERROTA!"}</h1>
          <div style="font-family:var(--font-display);font-size:32px;font-weight:700;margin:4px 0;">
            <span class="team-a-color">${this.escapeHtml(e.teamNames.A)} ${e.setsWon.A}</span>
            <span style="color:#b8c7d9;margin:0 10px;">×</span>
            <span class="team-b-color">${e.setsWon.B} ${this.escapeHtml(e.teamNames.B)}</span>
          </div>
          <div class="set-chips">${s}</div>

          <table class="stats-table">
            <thead>
              <tr>
                <th>Estatística</th>
                <th class="team-a-color">${this.escapeHtml(e.teamNames.A)}</th>
                <th class="team-b-color">${this.escapeHtml(e.teamNames.B)}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Aces</td>
                <td><strong>${e.stats.A.aces}</strong></td>
                <td><strong>${e.stats.B.aces}</strong></td>
              </tr>
              <tr>
                <td>Ataques / Cortadas</td>
                <td><strong>${e.stats.A.attacks}</strong></td>
                <td><strong>${e.stats.B.attacks}</strong></td>
              </tr>
              <tr>
                <td>Bloqueios</td>
                <td><strong>${e.stats.A.blocks}</strong></td>
                <td><strong>${e.stats.B.blocks}</strong></td>
              </tr>
              <tr>
                <td>Erros</td>
                <td><strong>${e.stats.A.errors}</strong></td>
                <td><strong>${e.stats.B.errors}</strong></td>
              </tr>
            </tbody>
          </table>

          <div class="btn-row">
            <button class="btn btn-secondary" style="flex:0.75;" id="btn-end-menu">
              ${this.isOnlineMatch?"Sair da Sala":"Voltar ao Menu"}
            </button>
            <button class="btn btn-primary" style="flex:1;" id="btn-end-rematch">${c}</button>
          </div>
        </div>
      </div>
    `,document.getElementById("btn-end-rematch")?.addEventListener("click",()=>{this.actions.onUiClick(),this.isOnlineMatch?this.actions.onRequestRematch():this.actions.onRematch()}),document.getElementById("btn-end-menu")?.addEventListener("click",()=>{this.actions.onUiClick(),this.isOnlineMatch?this.actions.onLeaveRoom():this.actions.onQuitToMenu()})}showTransientTiming(e,t,i,s){const o=this.hudRefs;o&&(o.timingGrade.textContent=e,o.timingGrade.className=`timing-grade timing-${i}`,o.timingSub.textContent=t,s&&s>0?(o.timingSpeed.style.display="block",o.timingSpeed.textContent=`${s} km/h`):o.timingSpeed.style.display="none",o.timingToast.classList.remove("show"),o.timingToast.offsetWidth,o.timingToast.classList.add("show"),this.timingHideTimer=1.05)}updateHUD(e,t,i,s,o,r,a=1,c=null){const l=this.hudRefs;if(!l)return;this.isTrainingMode&&c&&(this.trainingStatus=c,this.refreshTrainingTopBar()),l.scoreA.textContent=String(e.score.A),l.scoreB.textContent=String(e.score.B),l.setsA.textContent=`S ${e.setsWon.A}`,l.setsB.textContent=`S ${e.setsWon.B}`,l.setTag.textContent=`SET ${e.currentSet}/${e.config.bestOf}`,l.serveDotA.classList.toggle("off",e.servingTeam!=="A"),l.serveDotB.classList.toggle("off",e.servingTeam!=="B");const u=I.rules.maxTouchesPerTeam,d=Math.min(u,e.teamTouchCount);l.touchCountText.textContent=`TOQUES ${d}/${u}`;for(let m=0;m<3;m++)l.touchPips[m].className="pip",m<d&&l.touchPips[m].classList.add(e.currentSideTeam==="B"?"filled-b":"filled-a");if(l.slowMoBadge.style.display=!this.isOnlineMatch&&s?"inline-block":"none",r){l.netBadge.style.display="inline-flex";const m=r.status;l.netBadge.innerHTML=`<span class="status-dot ${m}"></span> ${r.rttMs} ms`,l.reconnectBanner.style.display=r.status==="reconnecting"||r.status==="disconnected"?"block":"none"}else l.netBadge.style.display="none",l.reconnectBanner.style.display="none";this.netNoticeTimer>0&&this.netNoticeText?(this.netNoticeTimer-=o,l.netToast.style.display="block",l.netToast.textContent=this.netNoticeText):l.netToast.style.display="none";const h=e.spikeCharge,f=!!(h&&h.playerId===this.localPlayerId);if(l.slowMoVignette.classList.toggle("active",!!(h&&h.useSlowMo)),l.spikePanel.style.display=f?"flex":"none",f&&h){const m=I.touch.spike,_=Math.round(h.power*100);l.spikeFill.style.height=`${_}%`,l.spikePct.textContent=`${_}%`,l.spikeSpeed.textContent=`${h.predictedSpeedKmh} km/h`,l.spikeGoldZone.style.display=h.hasGoldZone?"block":"none",l.spikeGoldZone.style.bottom=`${Math.round(m.spikeGoldZoneStart*100)}%`,l.spikeGoldZone.style.height=`${Math.round((m.spikeGoldZoneEnd-m.spikeGoldZoneStart)*100)}%`;const b=h.hasGoldZone&&h.power>=m.spikeGoldZoneStart&&h.power<=m.spikeGoldZoneEnd;h.predictedInBounds?b?(l.spikeBounds.textContent="★ ZONA DOURADA!",l.spikeBounds.className="spike-bar-bounds spike-bounds-gold"):(l.spikeBounds.textContent="✓ DENTRO",l.spikeBounds.className="spike-bar-bounds spike-bounds-in"):(l.spikeBounds.textContent="⚠ FORA!",l.spikeBounds.className="spike-bar-bounds spike-bounds-out")}const p=e.players.find(m=>m.id===this.localPlayerId)??e.players[0];e.config.teamFormat>=3?(l.rowBadge.style.display="inline-flex",l.rowBadge.textContent=p.isFrontRow?"🛡️ FRENTE":"🏃 FUNDO",l.rowBadge.className=p.isFrontRow?"row-role-badge row-front":"row-role-badge row-back"):l.rowBadge.style.display="none";const y=(e.phase==="serve_ready"||e.phase==="serve_toss")&&e.activeServerId===this.localPlayerId,g=e.phase==="rally"&&p.setCharging&&!f;if(l.servePanel.style.display=y?"block":"none",l.setPanel.style.display=!y&&g?"block":"none",l.footerHint.style.display=y||g||f?"none":"flex",g){const m=Math.round(p.setCharge*100);l.setFill.style.width=`${m}%`;const _=p.setCharge<.35?"RÁPIDA":p.setCharge<.75?"CLÁSSICA":"ALTA";l.setLabel.textContent=`${m}% • ${_}`}if(y){if(this.isTrainingMode)l.serveClock.style.display="none";else{l.serveClock.style.display="inline-flex";const w=Math.max(0,e.serveClockRemaining);l.serveClock.textContent=`⏱️ ${w.toFixed(1)}s`,l.serveClock.className=w<=2?"serve-clock-badge serve-clock-danger":w<=3.5?"serve-clock-badge serve-clock-warn":"serve-clock-badge"}const m=I.serve,_=Math.max(.01,m.tossMaxHeightLevel-m.tossMinHeightLevel),b=Math.max(0,Math.min(1,(e.serveTossHeight-m.tossMinHeightLevel)/_));let v=e.phase;if(e.phase==="serve_ready"&&e.serveTossCharging){v="serve_ready_toss";const w=Math.round(b*100),x=b>=.95?"MÁXIMA!":b>=.72?"ALTA":b>=.38?"MÉDIA":"BAIXA";l.serveTitle.textContent=`🏐 Altura do Lançamento • ${w}% • ${x}`,l.serveTitle.style.color=b>=.95?"#ff4d4f":"#ffe066",l.serveSweetZone.style.display="none",l.serveFill.classList.add("serve-bar-fill--toss"),l.serveFill.classList.toggle("serve-bar-fill--max",b>=.95),l.serveFill.style.width=`${w}%`}else if(e.phase==="serve_toss"){v="serve_toss";const w=Math.round(b*100);l.serveTitle.textContent=`⚡ Bola no Ar (${w}%) • Pule e Corte para Alta Potência!`,l.serveTitle.style.color=b>=.95?"#ff6b6b":"#63e6be",l.serveSweetZone.style.display="none",l.serveFill.classList.add("serve-bar-fill--toss"),l.serveFill.classList.toggle("serve-bar-fill--max",b>=.95),l.serveFill.style.width=`${w}%`}else v="serve_ready_idle",l.serveTitle.textContent=e.serveCharging?`⚡ Força do Saque Simples • ${Math.round(e.serveCharge*100)}%`:"⚡ Preparação do Saque",l.serveTitle.style.color="",l.serveSweetZone.style.display="block",l.serveFill.classList.remove("serve-bar-fill--toss","serve-bar-fill--max"),l.serveFill.style.width=`${Math.round(e.serveCharge*100)}%`;this.lastServeHintPhase!==v&&(this.lastServeHintPhase=v,v==="serve_toss"?l.serveHint.innerHTML=`<div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">WASD</span> Posicionar</span>
               <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular</span>
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Clique Esq / J</span> Cortada de Saque (no ar)</span>
             </div>`:v==="serve_ready_toss"?l.serveHint.innerHTML=`<div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Mouse</span> Local do Lançamento</span>
               <span class="hud-key-item"><span class="hud-key-badge">Soltar Clique Dir / K</span> Lançar Bola</span>
             </div>`:l.serveHint.innerHTML=`<div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">WASD</span> Posicionar</span>
               <span class="hud-key-item"><span class="hud-key-badge">Espaço</span> Pular</span>
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Mouse</span> Local / Mira</span>
             </div>
             <div class="serve-hint-row">
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Segurar Clique Dir / K</span> Lançar (Altura + Local)</span>
               <span class="hud-key-item"><span class="hud-key-badge">🖱️ Segurar Clique Esq / J</span> Saque Simples</span>
               ${this.isTrainingMode?`<span class="hud-key-item"><span class="hud-key-badge">F</span> Lançar c/ Config</span>
                      <span class="hud-key-item"><span class="hud-key-badge">R</span> Reiniciar</span>`:""}
             </div>`)}else this.lastServeHintPhase=null;if(e.lastTouchEvent&&e.lastTouchEvent.tick!==this.lastShownTouchTick&&(this.lastShownTouchTick=e.lastTouchEvent.tick,(e.lastTouchEvent.playerId===this.localPlayerId||e.lastTouchEvent.touchType==="block"||e.lastTouchEvent.touchType==="spike"||e.lastTouchEvent.touchType==="serve_jump")&&this.showTimingToast(e.lastTouchEvent)),this.timingHideTimer>0&&(this.timingHideTimer-=o,this.timingHideTimer<=0&&l.timingToast.classList.remove("show")),(e.phase==="point_scored"||e.phase==="set_over")&&e.lastPointBanner?(l.pointBanner.style.display="block",l.pointTitle.textContent=e.lastPointBanner.label,l.pointDetail.textContent=e.lastPointBanner.detail):l.pointBanner.style.display="none",l.debugPanel.style.display=i?"block":"none",i){const m=document.getElementById("dbg-fps-badge");m&&(m.textContent=this.isOnlineMatch?`${t} FPS`:`${t} FPS ${s?"(0.35x)":"(1.0x)"}`);const _=e.ball,b=_.prediction,v=e.lastTouchEvent,w=e.lastSpikeDebug,x=I.touch.spike,E=e.players.map(A=>`<div>${A.team} ${this.escapeHtml(A.name.padEnd(7," "))} [${A.id===this.localPlayerId?"LOCAL":A.controller==="bot"?A.aiState.toUpperCase():"REMOTE"}] ${A.isFrontRow?"FRT":"FND"} y=${A.position.y.toFixed(1)} ${A.isBlocking?"BLK":""}</div>`).join("");if(l.debugBody.innerHTML=`
        <div>Phase: <strong>${e.phase}</strong> | Tick: ${e.tick} | timeScale: <strong>${a.toFixed(2)}x</strong> | Serve8s: ${e.serveClockRemaining.toFixed(1)}s</div>
        <div>Ball: (${_.position.x.toFixed(1)}, ${_.position.y.toFixed(1)}, ${_.position.z.toFixed(1)}) v=${Math.hypot(_.velocity.x,_.velocity.y,_.velocity.z).toFixed(1)} m/s</div>
        <div>Pred: (${b.landingPos.x.toFixed(1)}, ${b.landingPos.z.toFixed(1)}) t=${b.timeToLand.toFixed(2)}s ${b.inBounds?"IN":"OUT"}</div>
        <div class="debug-section">
          <div style="color:#ffd43b;font-weight:700;">Cortada (PERF ±${x.spikePerfectWindow}s | GOOD ±${x.spikeGoodWindow}s):</div>
          <div>${w?`Click: ${w.timingOffsetSec>=0?"+":""}${w.timingOffsetSec.toFixed(3)}s → <strong>${w.grade.toUpperCase()}</strong>${w.goldBonus?" ★GOLD":""}`:"Nenhuma cortada ainda"}</div>
          <div>${w?`Barra: <strong>${Math.round(w.power*100)}%</strong> | Vel: <strong>${w.speedKmh} km/h</strong> (${w.speedMs.toFixed(1)} m/s)`:""}</div>
          <div>${w?`Queda prev.: (${w.predictedLanding.x.toFixed(1)}, ${w.predictedLanding.z.toFixed(1)}) ${w.predictedInBounds?"IN":"OUT"}`:""}</div>
          <div>Last Touch: ${v?`${v.playerName} ${v.touchType} -> ${v.grade.toUpperCase()}`:"none"}</div>
        </div>
        <div class="debug-section">
          <div style="color:#ffd43b;font-weight:700;">Jogadores (${e.config.difficulty}):</div>
          ${E}
        </div>
      `,r){const A=r.localTick-r.serverTick;l.debugNetBody.innerHTML=`
          <div class="debug-section">
            <div style="color:#ffd43b;font-weight:700;">Rede (${r.status.toUpperCase()}):</div>
            <div>RTT: <strong>${r.rttMs} ms</strong> | Snapshots/s: <strong>${r.snapshotsPerSec}</strong></div>
            <div>Server Tick: ${r.serverTick} | Local: ${r.localTick} (Δ ${A>=0?"+":""}${A})</div>
            <div>Avg Packet: ${r.avgPacketBytes} B | Pending Seq: ${r.pendingInputs}</div>
            <div>Pred Error: <strong>${r.predictionErrorMeters.toFixed(3)} m</strong> | Sim: ${r.simLatencyMs}ms / ${r.simLossPercent}%</div>
          </div>
        `}else l.debugNetBody.innerHTML=""}}showTimingToast(e){const t=e.touchType==="spike"||e.touchType==="serve_jump",i=!!(t&&e.goldBonus),s=i?e.touchType==="serve_jump"?"PERFECT SERVE SPIKE!":"PERFECT SPIKE!":e.grade==="perfect"?"PERFECT!":e.grade==="good"?"GOOD":e.grade==="miss"?"MISS":"BAD",o=i?"gold":e.grade;this.showTransientTiming(s,`${e.playerName} • ${dE[e.touchType]}`,o,t?e.speedKmh:void 0)}refreshTrainingTopBar(){const e=this.hudRefs;if(!e||!this.isTrainingMode)return;const t=Wr[this.trainingStatus.activity];if(e.trainingActivityLabel&&(e.trainingActivityLabel.textContent=`${t.icon} TREINO • ${t.short}`),e.trainingSummary&&(e.trainingSummary.textContent=this.trainingStatus.lastShotSummary??`${t.title} • Repetições: ${this.trainingStatus.attempts} • R reinicia`),e.trainingHoldBtn&&(e.trainingHoldBtn.textContent=this.trainingStatus.holdingBall?"🏐 Soltar Bola (E)":"🏐 Pegar Bola (E)"),e.trainingGuideChip)if(this.trainingStatus.activity==="serve"&&this.selectedServeGuideStyle){const i=hE(this.selectedServeGuideStyle);e.trainingGuideChip.style.display="flex",e.trainingGuideChip.innerHTML=`
          <span class="guide-chip-dot" style="background:${i.accentHex};"></span>
          <span><strong>${this.escapeHtml(i.name)}:</strong> ${this.escapeHtml(i.tip)}</span>
          <button type="button" class="guide-chip-close" id="btn-close-guide-chip" title="Ocultar dica">✕</button>
        `,document.getElementById("btn-close-guide-chip")?.addEventListener("click",()=>{this.selectedServeGuideStyle=null,this.refreshTrainingTopBar()})}else e.trainingGuideChip.style.display="none"}renderTrainingModal(){const e=this.hudRefs?.trainingModalHost;if(!e)return;if(!this.trainingMenuTab){e.innerHTML="";return}const t=this.trainingMenuTab,i=this.trainingConfig,s=["serve","spike","set","receive","free"],o=Math.round(i.tossHeight*100),r=Math.round(i.servePower*100),a=`
      <div class="training-activity-grid">
        ${s.map(d=>{const h=Wr[d],f=i.activity===d;return`
              <button type="button" class="training-act-card ${f?"active":""}" data-tr-act="${d}">
                <div class="training-act-head">
                  <span class="training-act-icon">${h.icon}</span>
                  <span class="training-act-title">${h.title}</span>
                  ${f?'<span class="badge-ready">Atual</span>':""}
                </div>
                <div class="training-act-desc">${h.desc}</div>
              </button>
            `}).join("")}
      </div>

      <div class="controls-section-title" style="margin-top:14px;">Controle da Sessão</div>
      <div class="training-session-actions">
        <button type="button" class="btn btn-teal" id="tr-m-restart-serve">🔁 Reiniciar Saque</button>
        <button type="button" class="btn btn-secondary" id="tr-m-restart-drill">↺ Reiniciar Jogada</button>
        <button type="button" class="btn btn-secondary" id="tr-m-free">🏃 Movimentação Livre</button>
        <button type="button" class="btn btn-secondary" id="tr-m-reset-all">🔄 Reiniciar Treinamento</button>
      </div>
    `,c=`
      <div class="training-settings-scroll">
        <div class="field-group">
          <div class="field-label">Tipo de Atividade</div>
          <div class="pill-group">
            ${s.map(d=>{const h=Wr[d];return`<button type="button" class="pill-btn ${i.activity===d?"active":""}" data-tr-cfg-act="${d}" style="min-width:86px;padding:7px 8px;font-size:12px;">${h.icon} ${h.short}</button>`}).join("")}
          </div>
        </div>

        <div class="training-cfg-grid">
          <div class="training-cfg-box">
            <div class="training-cfg-box-title">🧍 Posição Inicial do Jogador</div>
            <div class="field-label"><span>Lateral (X)</span><span id="trv-px">${i.playerStartX.toFixed(1)}m</span></div>
            <input type="range" id="tri-px" class="range-input" min="-4.5" max="4.5" step="0.2" value="${i.playerStartX}" />
            <div class="field-label" style="margin-top:8px;"><span>Profundidade (Z)</span><span id="trv-pz">${i.playerStartZ.toFixed(1)}m</span></div>
            <input type="range" id="tri-pz" class="range-input" min="1.2" max="13.0" step="0.2" value="${i.playerStartZ}" />
          </div>

          <div class="training-cfg-box">
            <div class="training-cfg-box-title">🏐 Posição Inicial da Bola</div>
            <div class="field-label"><span>Lateral (X)</span><span id="trv-bx">${i.ballStartX.toFixed(1)}m</span></div>
            <input type="range" id="tri-bx" class="range-input" min="-4.5" max="4.5" step="0.2" value="${i.ballStartX}" />
            <div class="field-label" style="margin-top:6px;"><span>Altura (Y)</span><span id="trv-by">${i.ballStartY.toFixed(1)}m</span></div>
            <input type="range" id="tri-by" class="range-input" min="0.3" max="5.0" step="0.1" value="${i.ballStartY}" />
            <div class="field-label" style="margin-top:6px;"><span>Profundidade (Z)</span><span id="trv-bz">${i.ballStartZ.toFixed(1)}m</span></div>
            <input type="range" id="tri-bz" class="range-input" min="-8.5" max="12.5" step="0.2" value="${i.ballStartZ}" />
          </div>

          <div class="training-cfg-box">
            <div class="training-cfg-box-title">📈 Lançamento (Altura & Direção)</div>
            <div class="field-label"><span>Altura do Lançamento</span><span id="trv-th">${o}% ${o>=95?"(MÁXIMA!)":""}</span></div>
            <input type="range" id="tri-th" class="range-input" min="0.08" max="1.0" step="0.02" value="${i.tossHeight}" />
            <div class="field-label" style="margin-top:8px;"><span>Direção do Lançamento</span><span id="trv-td">${i.tossDirectionX>=0?"+":""}${i.tossDirectionX.toFixed(2)}</span></div>
            <input type="range" id="tri-td" class="range-input" min="-1.0" max="1.0" step="0.05" value="${i.tossDirectionX}" />
          </div>

          <div class="training-cfg-box">
            <div class="training-cfg-box-title">🎯 Local do Lançamento & Potência</div>
            <div class="field-label"><span>Local X</span><span id="trv-tx">${i.tossTargetX.toFixed(1)}m</span></div>
            <input type="range" id="tri-tx" class="range-input" min="-4.5" max="4.5" step="0.2" value="${i.tossTargetX}" />
            <div class="field-label" style="margin-top:6px;"><span>Local Z</span><span id="trv-tz">${i.tossTargetZ.toFixed(1)}m</span></div>
            <input type="range" id="tri-tz" class="range-input" min="1.0" max="13.0" step="0.2" value="${i.tossTargetZ}" />
            <div class="field-label" style="margin-top:6px;"><span>Potência do Saque</span><span id="trv-sp">${r}%</span></div>
            <input type="range" id="tri-sp" class="range-input" min="0.35" max="1.0" step="0.02" value="${i.servePower}" />
          </div>
        </div>

        <div class="btn-row" style="margin-top:12px;">
          <button type="button" class="btn btn-ghost" id="tr-cfg-defaults">Restaurar Padrões</button>
          <button type="button" class="btn btn-teal" style="flex:1;" id="tr-cfg-apply-restart">↺ Aplicar e Reiniciar Jogada</button>
        </div>
      </div>
    `,l=`
      <div class="training-settings-scroll">
        <div class="serve-guide-intro">
          Material opcional de consulta sobre os estilos de saque. Você pode selecionar um estilo para exibir uma dica discreta no treino de saque, ou ignorar e praticar livremente.
        </div>
        <div class="serve-guide-grid">
          ${Ml.map(d=>{const h=this.selectedServeGuideStyle===d.id;return`
              <div class="serve-guide-card ${h?"active":""}" style="border-color:${h?d.accentHex:"rgba(255,255,255,0.13)"};">
                <div class="serve-guide-illus">${d.illustrationSvg}</div>
                <div class="serve-guide-body">
                  <div class="serve-guide-head">
                    <strong style="color:${d.accentHex};font-size:15px;">${this.escapeHtml(d.name)}</strong>
                    <span class="serve-guide-sub">${this.escapeHtml(d.subtitle)}</span>
                  </div>
                  <p class="serve-guide-desc">${this.escapeHtml(d.description)}</p>
                  <div class="serve-guide-tip">💡 <em>Dica opcional:</em> ${this.escapeHtml(d.tip)}</div>
                  <div class="serve-guide-card-actions">
                    <button type="button" class="pill-btn ${h?"active":""}" data-guide-select="${d.id}" style="padding:5px 10px;font-size:11px;flex:none;">
                      ${h?"✓ Dica ativa no Treino de Saque (Desativar)":"📌 Mostrar dica discreta no Saque"}
                    </button>
                  </div>
                </div>
              </div>
            `}).join("")}
        </div>
      </div>
    `;e.innerHTML=`
      <div class="screen-overlay training-overlay">
        <div class="card card-lobby">
          <div class="lobby-header">
            <div>
              <div class="brand-badge">🎯 Área Exclusiva • Sem Pontuação</div>
              <h2 class="title-lg" style="margin-bottom:0;">Menu de Treinamento</h2>
            </div>
            <span class="status-pill"><span class="status-dot connecting"></span> Pausado</span>
          </div>

          <div class="pill-group" style="margin-bottom:14px;">
            <button type="button" class="pill-btn ${t==="activities"?"active":""}" id="tr-tab-act">📋 Atividades & Sessão</button>
            <button type="button" class="pill-btn ${t==="settings"?"active":""}" id="tr-tab-cfg">⚙️ Configurações</button>
            <button type="button" class="pill-btn ${t==="serve_guide"?"active":""}" id="tr-tab-guide">📖 Guia de Saques</button>
          </div>

          ${t==="activities"?a:t==="settings"?c:l}

          <div class="btn-row" style="margin-top:14px;">
            <button type="button" class="btn btn-ghost" id="tr-m-quit">🚪 Voltar ao Menu Principal</button>
            <button type="button" class="btn btn-primary" style="flex:1;" id="tr-m-resume">▶ Continuar Treino</button>
          </div>
        </div>
      </div>
    `;const u=()=>{this.trainingMenuTab=null,this.renderTrainingModal(),this.actions.onTrainingSetMenuOpen(!1)};if(document.getElementById("tr-tab-act")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab="activities",this.renderTrainingModal()}),document.getElementById("tr-tab-cfg")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab="settings",this.renderTrainingModal()}),document.getElementById("tr-tab-guide")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab="serve_guide",this.renderTrainingModal()}),document.getElementById("tr-m-resume")?.addEventListener("click",()=>{this.actions.onUiClick(),u()}),document.getElementById("tr-m-quit")?.addEventListener("click",()=>{this.actions.onUiClick(),this.trainingMenuTab=null,this.actions.onQuitToMenu()}),t==="serve_guide")e.querySelectorAll("[data-guide-select]").forEach(d=>{d.addEventListener("click",()=>{this.actions.onUiClick();const h=d.dataset.guideSelect;this.selectedServeGuideStyle=this.selectedServeGuideStyle===h?null:h,this.refreshTrainingTopBar(),this.renderTrainingModal()})});else if(t==="activities")e.querySelectorAll("[data-tr-act]").forEach(d=>{d.addEventListener("click",()=>{this.actions.onUiClick();const h=d.dataset.trAct;this.actions.onTrainingSetActivity(h),u()})}),document.getElementById("tr-m-restart-serve")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onTrainingRestartServe(),u()}),document.getElementById("tr-m-restart-drill")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onTrainingRestartDrill(),u()}),document.getElementById("tr-m-free")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onTrainingEnterFree(),u()}),document.getElementById("tr-m-reset-all")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onTrainingResetAll(),u()});else{e.querySelectorAll("[data-tr-cfg-act]").forEach(h=>{h.addEventListener("click",()=>{this.actions.onUiClick();const f=h.dataset.trCfgAct;this.actions.onTrainingSetActivity(f)})});const d=(h,f,p,y)=>{const g=document.getElementById(h);g&&g.addEventListener("input",()=>{const m=Number(g.value),_=document.getElementById(f);_&&(_.textContent=y(m)),this.trainingConfig={...this.trainingConfig,[p]:m},this.actions.onTrainingUpdateConfig({[p]:m},!1)})};d("tri-px","trv-px","playerStartX",h=>`${h.toFixed(1)}m`),d("tri-pz","trv-pz","playerStartZ",h=>`${h.toFixed(1)}m`),d("tri-bx","trv-bx","ballStartX",h=>`${h.toFixed(1)}m`),d("tri-by","trv-by","ballStartY",h=>`${h.toFixed(1)}m`),d("tri-bz","trv-bz","ballStartZ",h=>`${h.toFixed(1)}m`),d("tri-th","trv-th","tossHeight",h=>{const f=Math.round(h*100);return`${f}% ${f>=95?"(MÁXIMA!)":""}`}),d("tri-td","trv-td","tossDirectionX",h=>`${h>=0?"+":""}${h.toFixed(2)}`),d("tri-tx","trv-tx","tossTargetX",h=>`${h.toFixed(1)}m`),d("tri-tz","trv-tz","tossTargetZ",h=>`${h.toFixed(1)}m`),d("tri-sp","trv-sp","servePower",h=>`${Math.round(h*100)}%`),document.getElementById("tr-cfg-defaults")?.addEventListener("click",()=>{this.actions.onUiClick();const h=Xi(this.trainingConfig.activity);this.actions.onTrainingUpdateConfig(h,!0)}),document.getElementById("tr-cfg-apply-restart")?.addEventListener("click",()=>{this.actions.onUiClick(),this.actions.onTrainingUpdateConfig({...this.trainingConfig},!0),u()})}}renderCustomize(){const e=this.draftAppearance,t=this.customizeTab,i=[{id:"short",label:"Curto"},{id:"medium",label:"Médio"},{id:"long",label:"Comprido"},{id:"spiky",label:"Espetado"},{id:"buzz",label:"Raspado"},{id:"wavy",label:"Ondulado"},{id:"curly",label:"Cacheado"}],s=[{id:"natural",label:"Natural"},{id:"thick",label:"Grossa"},{id:"arched",label:"Arqueada"},{id:"determined",label:"Determinada"}],o=[{id:"volleyball_jersey",label:"Camiseta de Vôlei"},{id:"tank_top",label:"Regata"},{id:"short_sleeve",label:"Manga Curta"},{id:"sport_shirt",label:"Camisa Esportiva"}],r=[{id:"volleyball_shorts",label:"Shorts de Vôlei"},{id:"sport_shorts",label:"Shorts Esportivo"},{id:"striped_shorts",label:"Shorts c/ Faixa"}],a=[{id:"sneaker",label:"Tênis"},{id:"flip_flop",label:"Chinelo"},{id:"barefoot",label:"Descalço"}],c=[{id:"none",label:"Nenhum"},{id:"headband",label:"Faixa"},{id:"cap",label:"Boné"},{id:"visor",label:"Viseira"}],l=[{id:"none",label:"Nenhuma"},{id:"both",label:"Ambas"},{id:"right",label:"Direita"}],u=[{id:"none",label:"Sem Meia"},{id:"short",label:"Curtas"},{id:"long",label:"Compridas"}],d=(v,w,x,E=!0)=>`
      <div class="swatch-row">
        ${w.map(A=>`<button type="button" class="color-swatch ${x.toLowerCase()===A.hex.toLowerCase()?"active":""}" data-cfield="${v}" data-chex="${A.hex}" title="${A.label}" style="background:${A.hex};"></button>`).join("")}
        ${E?`<label class="custom-color-btn" title="Cor personalizada">
                 <span>+</span>
                 <input type="color" data-ccustom="${v}" value="${x}" />
               </label>`:""}
      </div>
    `;let h="";t==="appearance"?h=`
        <div class="field-group">
          <div class="field-label">Tom de Pele (Corpo Inteiro)</div>
          ${d("skinColor",Ad,e.skinColor,!0)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Olhos</div>
          ${d("eyeColor",Pd,e.eyeColor,!0)}
        </div>
        <div class="field-group">
          <div class="field-label">Estilo das Sobrancelhas</div>
          <div class="pill-group">
            ${s.map(v=>`<button type="button" class="pill-btn ${e.eyebrowStyle===v.id?"active":""}" data-copt="eyebrowStyle" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
      `:t==="hair"?h=`
        <div class="field-group">
          <div class="field-label">Estilo do Cabelo (7 modelos)</div>
          <div class="pill-group">
            ${i.map(v=>`<button type="button" class="pill-btn ${e.hairStyle===v.id?"active":""}" data-copt="hairStyle" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Cor do Cabelo (ou Personalizada)</div>
          ${d("hairColor",Cd,e.hairColor,!0)}
        </div>
      `:t==="clothes"?h=`
        <div class="field-group">
          <div class="field-label">Parte Superior</div>
          <div class="pill-group">
            ${o.map(v=>`<button type="button" class="pill-btn ${e.topStyle===v.id?"active":""}" data-copt="topStyle" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Parte Inferior</div>
          <div class="pill-group">
            ${r.map(v=>`<button type="button" class="pill-btn ${e.bottomStyle===v.id?"active":""}" data-copt="bottomStyle" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Calçados</div>
          <div class="pill-group">
            ${a.map(v=>`<button type="button" class="pill-btn ${e.shoeStyle===v.id?"active":""}" data-copt="shoeStyle" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label"><span>Número da Camisa</span><strong id="cust-num-val">#${e.jerseyNumber}</strong></div>
          <div class="number-picker-row">
            <button type="button" class="btn btn-secondary" id="cust-num-dec" style="width:46px;padding:8px;">−</button>
            <input type="range" id="cust-num-range" class="range-input" min="1" max="99" step="1" value="${e.jerseyNumber}" />
            <button type="button" class="btn btn-secondary" id="cust-num-inc" style="width:46px;padding:8px;">+</button>
          </div>
        </div>
      `:t==="colors"?h=`
        <div class="field-group">
          <div class="field-label">Cor da Camisa</div>
          ${d("topColor",On,e.topColor,!0)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor do Detalhe / Faixa</div>
          ${d("topAccentColor",On,e.topAccentColor,!0)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Shorts</div>
          ${d("bottomColor",On,e.bottomColor,!0)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor do Calçado (Tênis / Chinelo)</div>
          ${d("shoeColor",On,e.shoeColor,!0)}
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Acessórios (Cabeça / Munhequeiras)</div>
          ${d("accessoryColor",On,e.accessoryColor,!0)}
        </div>
      `:h=`
        <div class="field-group">
          <div class="field-label">Acessório de Cabeça</div>
          <div class="pill-group">
            ${c.map(v=>`<button type="button" class="pill-btn ${e.headAccessory===v.id?"active":""}" data-copt="headAccessory" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Munhequeiras</div>
          <div class="pill-group">
            ${l.map(v=>`<button type="button" class="pill-btn ${e.wristbands===v.id?"active":""}" data-copt="wristbands" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Meias</div>
          <div class="pill-group">
            ${u.map(v=>`<button type="button" class="pill-btn ${e.socks===v.id?"active":""}" data-copt="socks" data-cval="${v.id}">${v.label}</button>`).join("")}
          </div>
        </div>
        <div class="field-group">
          <div class="field-label">Cor dos Acessórios</div>
          ${d("accessoryColor",On,e.accessoryColor,!0)}
        </div>
      `;const f=[{id:"appearance",icon:"👤",label:"Aparência"},{id:"hair",icon:"💇",label:"Cabelo"},{id:"clothes",icon:"👕",label:"Roupas"},{id:"colors",icon:"🎨",label:"Cores"},{id:"accessories",icon:"🧢",label:"Acessórios"}],p=[{id:"body",icon:"🧍",label:"Corpo"},{id:"face",icon:"👀",label:"Rosto"},{id:"hair",icon:"💇",label:"Cabelo"},{id:"top",icon:"👕",label:"Camisa"},{id:"bottom",icon:"🩳",label:"Shorts"},{id:"shoes",icon:"👟",label:"Calçados"},{id:"accessories",icon:"🧢",label:"Acessórios"}],y=Ls.some(v=>!this.customizerLayers[v]);this.root.innerHTML=`
      <div class="customizer-layout">
        <div class="customizer-stage" id="cust-drag-stage" title="Arraste para girar o personagem 360°">
          <div class="customizer-stage-top">
            <div class="customizer-stage-hint">🖱️ Arraste para girar 360°</div>
            <div class="customizer-layers-bar" title="Ative ou oculte cada camada da estrutura do personagem">
              <span class="customizer-layers-label">Camadas</span>
              ${p.map(v=>`<button type="button" class="layer-pill ${this.customizerLayers[v.id]?"active":"hidden-layer"}" data-clayer="${v.id}">${v.icon} ${v.label}</button>`).join("")}
              ${y?'<button type="button" class="layer-pill layer-reset-btn" id="cust-layers-all">👁️ Todas</button>':""}
            </div>
          </div>
          <div class="customizer-stage-controls">
            <button type="button" class="hud-pill-btn" id="cust-rot-left">⟲ Girar</button>
            <button type="button" class="hud-pill-btn" id="cust-rot-front">Frente</button>
            <button type="button" class="hud-pill-btn" id="cust-rot-back">Costas</button>
            <button type="button" class="hud-pill-btn" id="cust-rot-right">Girar ⟳</button>
            <button type="button" class="hud-pill-btn tr-btn-accent" id="cust-zoom-toggle">
              ${this.customizerFocus==="head"?"🔍 Corpo Inteiro":"🔍 Zoom Rosto"}
            </button>
          </div>
        </div>

        <div class="card customizer-panel">
          <div class="lobby-header" style="margin-bottom:10px;">
            <div>
              <div class="brand-badge">🎨 Estúdio de Personagem</div>
              <h2 class="title-lg" style="margin-bottom:0;">Personalizar Personagem</h2>
            </div>
            ${this.customizerSavedNotice?'<span class="badge-ready">✓ Salvo!</span>':""}
          </div>

          <div class="customizer-tabs">
            ${f.map(v=>`<button type="button" class="pill-btn ${t===v.id?"active":""}" data-ctab="${v.id}" style="min-width:0;padding:7px 8px;font-size:12px;">${v.icon} ${v.label}</button>`).join("")}
          </div>

          <div class="customizer-body">${h}</div>

          <div class="customizer-footer">
            <div class="btn-row" style="margin-top:0;">
              <button type="button" class="btn btn-secondary" id="cust-random">🎲 Aleatório</button>
              <button type="button" class="btn btn-secondary" id="cust-default">↺ Padrão</button>
            </div>
            <div class="btn-row" style="margin-top:8px;">
              <button type="button" class="btn btn-ghost" id="cust-back">← Voltar ao Menu</button>
              <button type="button" class="btn btn-primary" style="flex:1;" id="cust-save">💾 Salvar Alterações</button>
            </div>
          </div>
        </div>
      </div>
    `;const g=(v,w=!0)=>{this.draftAppearance={...this.draftAppearance,...v},this.customizerSavedNotice=!1,this.actions.onPreviewAppearance(this.draftAppearance),w&&this.renderCustomize()},m=document.getElementById("cust-drag-stage");if(m){let v=!1,w=0;m.addEventListener("pointerdown",E=>{E.target.closest("button")||(v=!0,w=E.clientX,m.setPointerCapture(E.pointerId))}),m.addEventListener("pointermove",E=>{if(!v)return;const A=E.clientX-w;w=E.clientX,this.customizerYaw+=A*.012});const x=()=>{v=!1};m.addEventListener("pointerup",x),m.addEventListener("pointercancel",x)}document.getElementById("cust-rot-left")?.addEventListener("click",()=>{this.customizerYaw-=Math.PI/4}),document.getElementById("cust-rot-right")?.addEventListener("click",()=>{this.customizerYaw+=Math.PI/4}),document.getElementById("cust-rot-front")?.addEventListener("click",()=>{this.customizerYaw=.2}),document.getElementById("cust-rot-back")?.addEventListener("click",()=>{this.customizerYaw=Math.PI+.15}),document.getElementById("cust-zoom-toggle")?.addEventListener("click",()=>{this.actions.onUiClick(),this.customizerFocus=this.customizerFocus==="head"?"full":"head",this.renderCustomize()}),this.root.querySelectorAll("[data-clayer]").forEach(v=>{v.addEventListener("click",()=>{this.actions.onUiClick();const w=v.dataset.clayer;this.customizerLayers[w]=!this.customizerLayers[w],this.actions.onSetCustomizerLayers({...this.customizerLayers}),this.renderCustomize()})}),document.getElementById("cust-layers-all")?.addEventListener("click",()=>{this.actions.onUiClick();for(const v of Ls)this.customizerLayers[v]=!0;this.actions.onSetCustomizerLayers({...this.customizerLayers}),this.renderCustomize()}),this.root.querySelectorAll("[data-ctab]").forEach(v=>{v.addEventListener("click",()=>{this.actions.onUiClick();const w=v.dataset.ctab;this.customizeTab=w,this.customizerFocus=w==="appearance"||w==="hair"?"head":"full",this.renderCustomize()})}),this.root.querySelectorAll("[data-copt]").forEach(v=>{v.addEventListener("click",()=>{this.actions.onUiClick();const w=v.dataset.copt,x=v.dataset.cval;g({[w]:x},!0)})}),this.root.querySelectorAll("[data-cfield]").forEach(v=>{v.addEventListener("click",()=>{this.actions.onUiClick();const w=v.dataset.cfield,x=v.dataset.chex;g({[w]:x},!0)})}),this.root.querySelectorAll("[data-ccustom]").forEach(v=>{v.addEventListener("input",()=>{const w=v.dataset.ccustom;g({[w]:v.value},!1)}),v.addEventListener("change",()=>{this.renderCustomize()})});const _=document.getElementById("cust-num-range"),b=(v,w)=>{const x=Math.max(1,Math.min(99,Math.round(v))),E=document.getElementById("cust-num-val");E&&(E.textContent=`#${x}`),g({jerseyNumber:x},w)};_?.addEventListener("input",()=>b(Number(_.value),!1)),document.getElementById("cust-num-dec")?.addEventListener("click",()=>{this.actions.onUiClick(),b(this.draftAppearance.jerseyNumber-1,!0)}),document.getElementById("cust-num-inc")?.addEventListener("click",()=>{this.actions.onUiClick(),b(this.draftAppearance.jerseyNumber+1,!0)}),document.getElementById("cust-random")?.addEventListener("click",()=>{this.actions.onUiClick(),g(Zp(),!0)}),document.getElementById("cust-default")?.addEventListener("click",()=>{this.actions.onUiClick(),g({...It},!0)}),document.getElementById("cust-save")?.addEventListener("click",()=>{this.actions.onUiClick(),this.savedAppearance={...this.draftAppearance},this.customizerSavedNotice=!0,this.actions.onSaveAppearance(this.savedAppearance),this.renderCustomize()}),document.getElementById("cust-back")?.addEventListener("click",()=>{this.actions.onUiClick(),this.draftAppearance={...this.savedAppearance};for(const v of Ls)this.customizerLayers[v]=!0;this.actions.onCancelAppearance(),this.setScreen("menu")})}escapeHtml(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}}class mE{renderer;humanInput;sound=new Rp;ui;loop;netClient;session=null;onlineSession=null;trainingSession=null;lastOfflineConfig=null;settings;appearance;debugVisible=!1;constructor(){const e=document.getElementById("canvas-container"),t=document.getElementById("ui-root");this.settings=Jp(),this.appearance=Xp();const i=mu(),s=jp();this.renderer=new uE(e),this.renderer.applyQuality(this.settings.quality),this.renderer.setLocalAppearance(this.appearance),this.humanInput=new Qp(this.renderer.renderer.domElement),this.humanInput.setSensitivity(this.settings.sensitivity),this.humanInput.setAimProjector((o,r,a)=>{const c=this.session?.getRenderState(),l=this.session?.getLocalTeam()??"A",u=c?c.teamSides[l]:1,d=c?.phase==="serve_ready"&&(!this.trainingSession||this.trainingSession.getConfig().activity==="serve");return this.renderer.projectPointerToCourtAim(o,r,u,a,d)}),this.sound.setVolume(this.settings.volume),this.netClient=new k_(s,i||"Jogador",{onStatusChange:o=>{this.ui.setConnectionStatus(o)},onError:(o,r)=>{this.ui.setOnlineError(r)},onRoomState:o=>{this.ui.setRoomState(o),o.phase==="lobby"&&this.ui.getScreen()!=="lobby"&&(this.cleanupSession(),this.ui.setScreen("lobby"))},onMatchStart:(o,r,a)=>{this.startOnlineMatch(o,r,a)},onSnapshot:(o,r,a,c)=>{this.onlineSession?.onSnapshot(o,r,a,c)},onEvents:(o,r)=>{this.onlineSession?.onEvents(o,r)},onMatchEnd:o=>{this.onlineSession?.onMatchEnd(o),this.humanInput.setEnabled(!1),this.ui.setScreen("end",o)},onPlayerLeft:(o,r)=>{this.ui.showNetNotice(`🤖 ${r} saiu — Bot assumiu o lugar`)},onPlayerReconnected:(o,r)=>{this.ui.showNetNotice(`⚡ ${r} reconectou à partida`)},onChat:o=>{this.ui.addChatMessage(o)}}),this.ui=new pE(t,i,s,this.settings,this.appearance,{onSavePlayerName:o=>{Yp(o),this.netClient.setPlayerName(o)},onStartMatch:o=>this.startOfflineMatch(o),onRematch:()=>{this.lastOfflineConfig&&this.startOfflineMatch(this.lastOfflineConfig)},onUpdateSettings:o=>{this.settings=o,Kp(o),this.renderer.applyQuality(o.quality),this.humanInput.setSensitivity(o.sensitivity),this.sound.setVolume(o.volume),this.session?.setSpikeSlowMoEnabled?.(o.spikeSlowMo)},onResumeMatch:()=>this.resumeMatch(),onPauseMatch:()=>this.pauseMatch(),onQuitToMenu:()=>this.quitToMenu(),onRestartRally:()=>this.restartRally(),onToggleSlowMo:()=>this.toggleSlowMo(),onToggleDebug:()=>this.toggleDebug(),onToggleGhost:()=>{const o=!this.renderer.debugOverlay.isShowGhost();this.renderer.debugOverlay.setShowGhost(o),this.ui.setShowGhost(o)},onSetNetSim:o=>{this.netClient.setNetSim(o)},onUiClick:()=>{this.sound.unlock(),this.sound.playUiClick()},onEnterOnlineMenu:()=>{this.netClient.connect(),this.ui.setScreen("online_menu")},onLeaveOnlineMenu:()=>{this.netClient.disconnect(),this.ui.setRoomState(null),this.ui.setScreen("menu")},onCreateRoom:o=>this.netClient.createRoom(o),onJoinRoom:o=>this.netClient.joinRoom(o),onQuickMatch:()=>this.netClient.quickMatch(),onLeaveRoom:()=>{this.netClient.leaveRoom(),this.cleanupSession(),this.ui.setRoomState(null),this.ui.setScreen("online_menu")},onChooseSlot:(o,r)=>this.netClient.chooseSlot(o,r),onSetReady:o=>this.netClient.setReady(o),onUpdateRoomConfig:o=>this.netClient.updateRoomConfig(o),onStartOnlineMatch:()=>this.netClient.startMatch(),onSendChat:o=>this.netClient.sendChat(o),onRequestRematch:()=>this.netClient.requestRematch(),onStartTraining:o=>this.startTrainingMode(o),onTrainingSetActivity:o=>{if(!this.trainingSession)return;const r=this.trainingSession.setActivity(o);this.sound.handleEvents(r,"A"),this.syncTrainingUI()},onTrainingUpdateConfig:(o,r)=>{if(!this.trainingSession)return;const a=this.trainingSession.updateConfig(o,r);this.sound.handleEvents(a,"A"),this.syncTrainingUI()},onTrainingRestartServe:()=>this.restartTrainingServe(),onTrainingRestartDrill:()=>this.restartTrainingDrill(),onTrainingEnterFree:()=>{if(!this.trainingSession)return;const o=this.trainingSession.enterFreeMove();this.sound.handleEvents(o,"A"),this.syncTrainingUI()},onTrainingResetAll:()=>{if(!this.trainingSession)return;const o=this.trainingSession.resetTraining();this.sound.handleEvents(o,"A"),this.syncTrainingUI()},onTrainingToggleBall:()=>{this.trainingSession&&(this.trainingSession.toggleHoldBall(),this.syncTrainingUI())},onTrainingLaunchConfiguredToss:()=>{this.trainingSession&&(this.trainingSession.launchConfiguredToss(),this.syncTrainingUI())},onTrainingSetMenuOpen:o=>{this.trainingSession&&(this.loop.setPaused(o),this.humanInput.setEnabled(!o))},onPreviewAppearance:o=>{this.renderer.setLocalAppearance(o)},onSaveAppearance:o=>{this.appearance={...o},qp(this.appearance),this.renderer.setLocalAppearance(this.appearance)},onCancelAppearance:()=>{this.renderer.resetPreviewLayers(),this.renderer.setLocalAppearance(this.appearance)},onSetCustomizerLayers:o=>{this.renderer.setPreviewLayerVisibility(o)}}),this.ui.setScreen("welcome"),this.loop=new Lp((o,r)=>this.onFixedTick(o,r),(o,r,a)=>this.onRenderFrame(r,a)),this.loop.start(),window.addEventListener("keydown",this.onGlobalKeyDown),document.getElementById("app")?.setAttribute("data-ready","true"),window.__VOLLEY_GAME__={ready:!0,getScreen:()=>this.ui.getScreen(),getFps:()=>this.loop.fps,isDebugVisible:()=>this.debugVisible,isSlowMo:()=>this.loop.isSlowMo(),getMatchState:()=>this.session?.getRenderState()??null,getNetStats:()=>this.session?.getNetDebugStats()??null,restartRally:()=>this.restartRally(),toggleDebug:()=>this.toggleDebug(),toggleSlowMo:()=>this.toggleSlowMo()}}cleanupSession(){this.session?.dispose(),this.session=null,this.onlineSession=null,this.trainingSession=null,this.loop.setPaused(!1),this.loop.setSlowMo(!1),this.loop.resetDynamicTimeScale(),this.sound.setSlowMoAudio(!1),this.sound.updateSpikeChargeRiser(!1,0,!1),this.humanInput.setEnabled(!1),this.renderer.resetEntities()}startTrainingMode(e="serve"){this.sound.unlock(),this.cleanupSession();const t=new $p(mu()||"Jogador",e);t.setSpikeSlowMoEnabled(this.settings.spikeSlowMo),this.session=t,this.trainingSession=t,this.ui.setMatchContext(!1,t.localPlayerId,!0),this.ui.setTrainingState(t.getConfig(),t.getStatus()),this.humanInput.setEnabled(!0);const i=t.getRenderState();this.renderer.snapCameraToPlayer(i,t.localPlayerId),this.ui.setScreen("playing",i),this.sound.handleEvents([{type:"whistle"}],"A")}syncTrainingUI(){this.trainingSession&&this.ui.setTrainingState(this.trainingSession.getConfig(),this.trainingSession.getStatus())}restartTrainingServe(){if(!this.trainingSession)return;const e=this.trainingSession.restartServe();this.loop.resetDynamicTimeScale(),this.sound.setSlowMoAudio(!1),this.sound.updateSpikeChargeRiser(!1,0,!1),this.sound.handleEvents(e,"A"),this.syncTrainingUI()}restartTrainingDrill(){if(!this.trainingSession)return;const e=this.trainingSession.restartDrill();this.loop.resetDynamicTimeScale(),this.sound.setSlowMoAudio(!1),this.sound.updateSpikeChargeRiser(!1,0,!1),this.sound.handleEvents(e,"A"),this.syncTrainingUI()}startOfflineMatch(e){this.sound.unlock(),this.cleanupSession(),this.lastOfflineConfig={...e};const t=new Gp(e);t.setSpikeSlowMoEnabled(this.settings.spikeSlowMo),this.session=t,this.ui.setMatchContext(!1,t.localPlayerId,!1),this.humanInput.setEnabled(!0);const i=t.getRenderState();this.renderer.snapCameraToPlayer(i,t.localPlayerId),this.ui.setScreen("playing",i),this.sound.handleEvents([{type:"whistle"}],t.getLocalTeam())}startOnlineMatch(e,t,i){this.sound.unlock(),this.cleanupSession();const s=new Vp(this.netClient,e,t,i);this.session=s,this.onlineSession=s,this.ui.setMatchContext(!0,e,!1),this.humanInput.setEnabled(!0),this.renderer.snapCameraToPlayer(t,e),this.ui.setScreen("playing",t),this.sound.handleEvents([{type:"whistle"}],s.getLocalTeam())}pauseMatch(){this.session&&(this.session.mode!=="online"&&this.loop.setPaused(!0),this.humanInput.setEnabled(!1),this.ui.setScreen("paused",this.session.getRenderState()))}resumeMatch(){this.session&&(this.loop.setPaused(!1),this.humanInput.setEnabled(!0),this.ui.setScreen("playing",this.session.getRenderState()))}quitToMenu(){this.cleanupSession(),this.ui.setScreen("menu")}restartRally(){if(!this.session||this.session.mode==="online")return;if(this.trainingSession){this.trainingSession.getConfig().activity==="serve"?this.restartTrainingServe():this.restartTrainingDrill();return}const e=this.session.restartRally();this.sound.handleEvents(e,this.session.getLocalTeam())}toggleSlowMo(){!this.session||this.session.mode==="online"||this.loop.toggleSlowMo()}toggleDebug(){this.debugVisible=!this.debugVisible,this.renderer.debugOverlay.setVisible(this.debugVisible)}onGlobalKeyDown=e=>{const t=e.target?.tagName;if(t==="INPUT"||t==="TEXTAREA")return;if(e.code==="F1"){e.preventDefault(),this.toggleDebug();return}const i=this.ui.getScreen();if(e.code==="Escape"){i==="playing"?this.trainingSession&&this.ui.isTrainingMenuOpen()?(this.ui.closeTrainingMenu(),this.loop.setPaused(!1),this.humanInput.setEnabled(!0)):this.pauseMatch():i==="paused"&&this.resumeMatch();return}if(i==="playing"&&this.trainingSession){if(e.code==="Tab"||e.code==="KeyM"){e.preventDefault();const s=!this.ui.isTrainingMenuOpen();this.ui.toggleTrainingMenu(s?"activities":null),this.loop.setPaused(s),this.humanInput.setEnabled(!s);return}this.ui.isTrainingMenuOpen()||(e.code==="KeyR"?this.restartRally():e.code==="KeyE"?(this.trainingSession.toggleHoldBall(),this.syncTrainingUI()):e.code==="KeyF"?(this.trainingSession.launchConfiguredToss(),this.syncTrainingUI()):e.code==="KeyT"&&this.toggleSlowMo());return}i==="playing"&&this.session?.mode==="offline"&&(e.code==="KeyR"?this.restartRally():e.code==="KeyT"&&this.toggleSlowMo())};onFixedTick(e,t){if(!this.session)return;const i=this.ui.getScreen();if(i!=="playing"&&!(i==="paused"&&this.session.mode==="online"))return;const s=this.humanInput.sample();this.session.mode==="online"&&i==="playing"&&(s.primaryAction||s.secondaryAction)&&this.sound.playOptimisticSwing();const o=this.session.step(e,s,t);if(o.length>0){this.sound.handleEvents(o,this.session.getLocalTeam()),this.renderer.handleEvents(o);for(const d of o)d.type==="spike_timing"&&d.grade?d.playerId===this.session.localPlayerId?this.ui.showTransientTiming(d.grade==="perfect"?"PERFECT!":"GOOD","SEGURE E SOLTE PARA CORTAR",d.grade==="perfect"?"perfect":"good"):this.ui.showTransientTiming("CORTADA!",`${d.playerName??"Adversário"} • MONTE O BLOQUEIO!`,"gold"):d.type==="spike_miss"&&d.playerId===this.session.localPlayerId&&this.ui.showTransientTiming("MISS","FORA DO ALCANCE","miss")}const r=this.session.getRenderState(),a=r.spikeCharge,c=!!(a&&a.useSlowMo);this.loop.setDynamicTimeScale(c?I.touch.spike.spikeSlowMoTimeScale:1),this.sound.setSlowMoAudio(c);const l=!!(a&&a.playerId===this.session.localPlayerId),u=!!(a&&a.hasGoldZone&&a.power>=I.touch.spike.spikeGoldZoneStart&&a.power<=I.touch.spike.spikeGoldZoneEnd);this.sound.updateSpikeChargeRiser(l,a?.power??0,u),this.session.mode==="offline"&&r.phase==="match_over"&&(this.loop.resetDynamicTimeScale(),this.sound.setSlowMoAudio(!1),this.sound.updateSpikeChargeRiser(!1,0,!1),this.humanInput.setEnabled(!1),this.ui.setScreen("end",r))}onRenderFrame(e,t){const i=this.ui.getScreen();if(this.session&&(i==="playing"||i==="paused")){const s=this.session.getRenderState(performance.now()),o=this.session.getNetDebugStats(),r=this.session.mode!=="online"&&this.loop.isPaused();this.renderer.renderMatch(s,r?0:e,this.session.localPlayerId,o?.authGhostPos??null,t,this.humanInput.getLiveAim()),i==="playing"&&this.ui.updateHUD(s,this.loop.fps,this.debugVisible,this.loop.isSlowMo(),e,o,t,this.trainingSession?.getStatus()??null)}else if(i==="customize"){const{yaw:s,focus:o}=this.ui.getCustomizerCameraState();this.renderer.renderCustomizerPreview(e,s,o)}else this.renderer.renderMenuBackdrop(e,i==="menu")}}new mE;
//# sourceMappingURL=index-F8kluEb6.js.map
