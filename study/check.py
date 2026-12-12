"""Independent cofactor algebra and explicit sinusoid reconstruction."""
import itertools,json,math,sys
from pathlib import Path
import numpy as np
out=Path(sys.argv[1] if len(sys.argv)>1 else 'results/first');cfg=json.loads(Path('STUDY_INPUTS.json').read_text());plans=json.loads((out/'plans.json').read_text());records=json.loads((out/'records.json').read_text());summary=json.loads((out/'summary.json').read_text());archive=np.load(out/'predictions.npz');alpha=[math.radians(a) for a in cfg['angles_degrees']];truth=np.array([math.radians(p) for p in cfg['true_azimuth_degrees']]);X=[[1.,math.cos(2*a),math.sin(2*a)] for a in alpha]

def inv(a):
 co=[]
 for i in range(3):
  row=[]
  for j in range(3):
   v=[[a[r][c] for c in range(3) if c!=j] for r in range(3) if r!=i];row.append((-1)**(i+j)*(v[0][0]*v[1][1]-v[0][1]*v[1][0]))
  co.append(row)
 det=sum(a[0][j]*co[0][j] for j in range(3));assert abs(det)>1e-12;return [[co[j][i]/det for j in range(3)] for i in range(3)]

checked=0
for pi,(profile,plan) in enumerate(zip(cfg['profiles'],plans)):
 scale=profile['relative_sigma'];allentries=[];assert plan['profile']==profile['id']
 for ids,e in zip(itertools.combinations(range(12),3),plan['designs']):
  assert list(ids)==e['indices'];B=inv([X[i] for i in ids]);cov=[[sum(B[i][p]*B[j][p]*scale[ids[p]]**2 for p in range(3)) for j in range(3)] for i in range(3)];a,b,c=cov[1][1],cov[1][2],cov[2][2];criterion=(a+c+math.sqrt((a-c)**2+4*b*b))/2;np.testing.assert_allclose(cov,e['covariance'],rtol=1e-10,atol=1e-10);assert abs(criterion-e['criterion'])<1e-9;allentries.append((ids,criterion))
 assert len(allentries)==220
 for arm,subset in [('fixed',[e for e in allentries if e[0]==(0,4,8)]),('rotated',[e for e in allentries if e[0] in [(i,i+4,i+8) for i in range(4)]]),('planned',allentries)]:
  best=subset[0]
  for e in subset[1:]:
   if e[1]<best[1]-1e-12:best=e
  assert list(best[0])==plan['policies'][arm]['indices']
 Z=np.random.Generator(np.random.PCG64(cfg['noise_seeds'][pi])).normal(size=(12,128,12));assert np.array_equal(Z,archive['noise'][pi]);base=np.array([[math.cos(2*(a-p)) for a in alpha] for p in truth]);gainterm=np.array([math.cos(4*a+math.pi/7) for a in alpha])
 for ni,sigma in enumerate(cfg['noise_scales']):
  for gi,gain in enumerate(cfg['gain_ripple']):
   for ri,rho in enumerate(cfg['degrees_of_polarization']):
    row=next(r for r in records if r['profile']==profile['id'] and r['sigma']==sigma and r['gain_ripple']==gain and r['rho']==rho);Y=(1+rho*base[:,None,:])*(1+gain*gainterm[None,None,:])+sigma*np.array(scale)[None,None,:]*Z
    for ai,arm in enumerate(['fixed','rotated','planned']):
     ids=plan['policies'][arm]['indices'];B=inv([X[i] for i in ids]);b=[sum(B[j][t]*Y[:,:,ids[t]] for t in range(3)) for j in range(3)];phase=np.array([[.5*math.atan2(b[2][p,q],b[1][p,q])%math.pi for q in range(128)] for p in range(12)]);np.testing.assert_allclose(phase,archive['angles'][pi,ni,gi,ri,:,:,ai],atol=1e-10,rtol=1e-10);error=np.abs((phase-truth[:,None]+math.pi/2)%math.pi-math.pi/2)*180/math.pi;m=row['metrics'][arm];assert abs(error.mean()-m['mean_absolute_axial_error_degrees'])<1e-9;np.testing.assert_allclose(error.mean(axis=1),m['phase_mean_errors'],atol=1e-9,rtol=1e-9);invalid=(b[0]<=0)|(np.sqrt(b[1]**2+b[2]**2)>b[0]);assert int(invalid.sum())==m['nonphysical_fits'];assert int((Y[:,:,ids]<0).sum())==m['negative_selected_observations'];checked+=phase.size
primary=[r for r in records if r['sigma']==.02 and r['gain_ripple']==0 and r['rho']==.2];g=np.array([r['metrics']['planned']['mean_absolute_axial_error_degrees']-r['metrics']['rotated']['mean_absolute_axial_error_degrees'] for r in primary]);draw=np.random.Generator(np.random.PCG64(cfg['bootstrap_seed'])).integers(0,12,size=(10000,12));ci=np.quantile(g[draw].mean(axis=1),[.025,.975]);assert abs(g.mean()-summary['primary_planned_minus_rotated_degrees'])<1e-12;np.testing.assert_allclose(ci,summary['primary_conditional_profile_bootstrap_ci'],rtol=1e-12,atol=1e-12);assert (checked,len(records),sum(len(p['designs']) for p in plans))==(1327104,288,2640);assert summary['policy_fits']==checked and summary['settings']==288;assert summary['primary_profiles_better']==sum(g < -1e-10) and summary['primary_profiles_worse']==sum(g > 1e-10);assert summary['primary_profiles_tied']==sum(abs(g)<=1e-10)
print('Independent cofactor checker:2640designs,1327104phasefits,288settings,allinvalid/negativecounts andpairedbootstrap passed')
