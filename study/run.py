"""Frozen, equal-frame-budget acquisition simulation; no hardware execution."""
import io,itertools,json,math,sys,zipfile
from pathlib import Path
import numpy as np

ARMS=['fixed','rotated','planned']

def save_archive(path,**arrays):
 with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  for name,a in sorted(arrays.items()):
   b=io.BytesIO();np.lib.format.write_array(b,np.asarray(a),allow_pickle=False);info=zipfile.ZipInfo(name+'.npy',date_time=(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,b.getvalue(),compresslevel=6)

def choose(entries):
 best=None
 for e in entries:
  if best is None or e['criterion']<best['criterion']-1e-12:best=e
 return best

def main(out):
 out=Path(out);assert not out.exists();out.mkdir(parents=True);cfg=json.loads(Path('STUDY_INPUTS.json').read_text());alpha=np.deg2rad(cfg['angles_degrees']);X=np.column_stack([np.ones(12),np.cos(2*alpha),np.sin(2*alpha)]);truth=np.deg2rad(cfg['true_azimuth_degrees']);combos=list(itertools.combinations(range(12),3));balanced=[(i,i+4,i+8) for i in range(4)];plans=[];records=[];predictions=np.empty((12,3,2,4,12,128,3));noise=np.empty((12,12,128,12))
 for pi,profile in enumerate(cfg['profiles']):
  scale=np.array(profile['relative_sigma']);entries=[]
  for ids in combos:
   matrix=X[list(ids)];det=float(np.linalg.det(matrix))
   if abs(det)<1e-12:continue
   inverse=np.linalg.inv(matrix);cov=(inverse*(scale[list(ids)]**2))@inverse.T;criterion=float(np.linalg.eigvalsh(cov[1:,1:])[-1]);entries.append({'indices':list(ids),'angles':[cfg['angles_degrees'][i] for i in ids],'criterion':criterion,'covariance':cov.tolist()})
  fixed=next(e for e in entries if tuple(e['indices'])==balanced[0]);rotated=choose([e for e in entries if tuple(e['indices']) in balanced]);planned=choose(entries);policy={'fixed':fixed,'rotated':rotated,'planned':planned};plans.append({'profile':profile['id'],'designs':entries,'policies':policy});rng=np.random.Generator(np.random.PCG64(cfg['noise_seeds'][pi]));Z=rng.normal(size=(12,128,12));noise[pi]=Z
  for ni,sigma in enumerate(cfg['noise_scales']):
   for gi,gain in enumerate(cfg['gain_ripple']):
    for ri,rho in enumerate(cfg['degrees_of_polarization']):
     mean=(1+rho*np.cos(2*(alpha[None,:]-truth[:,None])))*(1+gain*np.cos(4*alpha+np.pi/7))[None,:];Y=mean[:,None,:]+sigma*scale[None,None,:]*Z;metrics={}
     for ai,arm in enumerate(ARMS):
      ids=policy[arm]['indices'];beta=Y[:,:,ids]@np.linalg.inv(X[ids]).T;phi=(.5*np.arctan2(beta[:,:,2],beta[:,:,1]))%np.pi;predictions[pi,ni,gi,ri,:,:,ai]=phi;error=np.abs((phi-truth[:,None]+np.pi/2)%np.pi-np.pi/2)*180/np.pi;invalid=(beta[:,:,0]<=0)|(np.hypot(beta[:,:,1],beta[:,:,2])>beta[:,:,0]);metrics[arm]={'mean_absolute_axial_error_degrees':float(error.mean()),'phase_mean_errors':error.mean(axis=1).tolist(),'nonphysical_fits':int(invalid.sum()),'negative_selected_observations':int((Y[:,:,ids]<0).sum())}
     records.append({'id':f"{profile['id']}-s{sigma:g}-g{gain:g}-r{rho:g}",'profile':profile['id'],'sigma':sigma,'gain_ripple':gain,'rho':rho,'trials':1536,'metrics':metrics})
  print('Completed profile',profile['id'],flush=True)
 primary=[r for r in records if r['sigma']==.02 and r['gain_ripple']==0 and r['rho']==.2];g=np.array([r['metrics']['planned']['mean_absolute_axial_error_degrees']-r['metrics']['rotated']['mean_absolute_axial_error_degrees'] for r in primary]);rng=np.random.Generator(np.random.PCG64(cfg['bootstrap_seed']));draw=rng.integers(0,12,size=(10000,12));ci=np.quantile(g[draw].mean(axis=1),[.025,.975]);summary={'profiles':12,'settings':len(records),'trial_conditions':442368,'policy_fits':predictions.size,'designs_checked':sum(len(p['designs']) for p in plans),'primary_planned_minus_rotated_degrees':float(g.mean()),'primary_conditional_profile_bootstrap_ci':ci.tolist(),'primary_profiles_better':int((g < -1e-10).sum()),'primary_profiles_worse':int((g > 1e-10).sum()),'primary_profiles_tied':int((np.abs(g)<=1e-10).sum()),'primary_per_profile':{r['profile']:float(v) for r,v in zip(primary,g)},'scope':'Authored Gaussian measurement simulation only; no original capture/code/depth reconstruction or hardware gain.'}
 for name,data in [('plans',plans),('records',records),('summary',summary)]: (out/(name+'.json')).write_text(json.dumps(data,indent=2,allow_nan=False)+'\n')
 save_archive(out/'predictions.npz',noise=noise,angles=predictions)
if __name__=='__main__':main(sys.argv[1] if len(sys.argv)>1 else 'results/first')
