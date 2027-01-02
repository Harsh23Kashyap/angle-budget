import hashlib,json
from pathlib import Path
import numpy as np
cfg=json.loads(Path('STUDY_INPUTS.json').read_text());records=json.loads(Path('results/first/records.json').read_text());archive=np.load('results/first/predictions.npz');noise=archive['noise'];predictions=archive['angles'];alpha=np.deg2rad(cfg['angles_degrees']);truth=np.deg2rad(cfg['true_azimuth_degrees'])
for row in records:
 pi=next(i for i,p in enumerate(cfg['profiles']) if p['id']==row['profile']);ni=cfg['noise_scales'].index(row['sigma']);gi=cfg['gain_ripple'].index(row['gain_ripple']);ri=cfg['degrees_of_polarization'].index(row['rho']);scale=np.array(cfg['profiles'][pi]['relative_sigma']);mean=(1+row['rho']*np.cos(2*(alpha[None,:]-truth[:,None])))*(1+row['gain_ripple']*np.cos(4*alpha+np.pi/7))[None,:];observations=mean+row['sigma']*scale[None,:]*noise[pi,:,0,:];row['samples']=[{'true_degrees':float(cfg['true_azimuth_degrees'][i]),'observations':observations[i].tolist(),'saved_phase_radians':predictions[pi,ni,gi,ri,i,0,:].tolist()} for i in range(12)]
p=Path('website/data.json');p.write_text(json.dumps({'config':cfg,'summary':json.loads(Path('results/first/summary.json').read_text()),'plans':json.loads(Path('results/first/plans.json').read_text()),'cases':records},separators=(',',':'))+'\n');Path('website/release.json').write_text(json.dumps({'data_sha256':hashlib.sha256(p.read_bytes()).hexdigest()})+'\n')

from project_profiles import main as build_profiles
build_profiles()
