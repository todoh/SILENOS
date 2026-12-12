// Log-mel Kaldi features: 16 kHz, 25 ms Hamming windows, 10 ms shift,
// pre-emphasis 0.97, 80 filters. Constants are reused for every window.
const NFFT=512, WINDOW=400, HOP=160, BANDS=80, RATE=16000;
const mel=hz=>1127*Math.log(1+hz/700);
const low=mel(20), step=(mel(8000)-low)/(BANDS+1);
const hamming=Float64Array.from({length:WINDOW},(_,i)=>0.54-0.46*Math.cos(2*Math.PI*i/(WINDOW-1)));
const cos=Float64Array.from({length:NFFT/2},(_,i)=>Math.cos(-2*Math.PI*i/NFFT));
const sin=Float64Array.from({length:NFFT/2},(_,i)=>Math.sin(-2*Math.PI*i/NFFT));
const filters=Array.from({length:BANDS},(_,band)=>{
  const left=low+band*step, mid=left+step, right=mid+step;
  const weights=[];let start=-1;
  for(let bin=0;bin<NFFT/2;bin++){
    const m=mel(bin*RATE/NFFT), weight=Math.max(0,Math.min((m-left)/(mid-left),(right-m)/(right-mid)));
    if(weight>0){if(start<0)start=bin;weights.push(weight);}
  }
  return {start,weights};
});
function fft(re,im) {
  for(let i=1,j=0;i<NFFT;i++) {
    let bit=NFFT>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
    if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}
  }
  for(let size=2;size<=NFFT;size*=2) {
    const stride=NFFT/size;
    for(let start=0;start<NFFT;start+=size) for(let k=0;k<size/2;k++) {
      const c=cos[k*stride], s=sin[k*stride];
      const a=start+k,b=a+size/2, real=re[b]*c-im[b]*s, imaginary=re[b]*s+im[b]*c;
      re[b]=re[a]-real;im[b]=im[a]-imaginary;re[a]+=real;im[a]+=imaginary;
    }
  }
}
export function fbank(pcm) {
  const frames=Math.max(0,1+Math.floor((pcm.length-WINDOW)/HOP));
  const data=new Float32Array(frames*BANDS);
  const re=new Float64Array(NFFT), im=new Float64Array(NFFT), power=new Float64Array(NFFT/2);
  for(let frame=0;frame<frames;frame++) {
    re.fill(0);im.fill(0);
    let mean=0;for(let i=0;i<WINDOW;i++)mean+=pcm[frame*HOP+i]*32768;mean/=WINDOW;
    let previous=0;
    for(let i=0;i<WINDOW;i++){
      const sample=pcm[frame*HOP+i]*32768-mean;
      const emphasized=sample-0.97*(i?previous:sample);previous=sample;
      re[i]=emphasized*hamming[i];
    }
    fft(re,im);
    for(let i=0;i<power.length;i++)power[i]=re[i]*re[i]+im[i]*im[i];
    for(let band=0;band<BANDS;band++){
      const {start,weights}=filters[band];let sum=0;
      for(let i=0;i<weights.length;i++)sum+=power[start+i]*weights[i];
      data[frame*BANDS+band]=Math.log(Math.max(sum,1.1920928955078125e-7));
    }
  }
  return {data,frames};
}
