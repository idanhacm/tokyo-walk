// Real Web Audio render without a microphone, speakers or user gesture.
// Pan a bicycle from left to right and check stereo energy after settling.
module.exports = async function checkStreetMix() {
  if (streetAudio !== null) throw Error('Street sounds enabled by default');
  const rate=44100;
  const ctx=new OfflineAudioContext(2,rate,rate);
  const a=makeStreetMix(ctx);
  ambientVoice(a,'cycle',.65,-.9,1.1);
  a.loops.cycle.stereo.pan.setTargetAtTime(.9,.5,.02);
  const buffer=await ctx.startRendering();
  function energy(channel,begin,end) {
    const wave=buffer.getChannelData(channel);
    let sum=0;
    for(let i=Math.floor(rate*begin);i<rate*end;i++) sum+=wave[i]*wave[i];
    return sum;
  }
  const left=energy(0,.28,.47), right=energy(1,.73,.96);
  if(!(left>.001 && right>.001 && left>3*energy(1,.28,.47) && right>3*energy(0,.73,.96)))
    throw Error('Bicycle did not move across the stereo field');
  return 'Offline stereo bicycle pass checked';
};
