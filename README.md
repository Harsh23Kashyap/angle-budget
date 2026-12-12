# Angle Budget

A three-exposure polarization planning simulation related to Achuta Kadambi, Vage Taamazyan, Boxin Shi and Ramesh Raskar’s [Polarized 3D (ICCV 2015)](https://openaccess.thecvf.com/content_iccv_2015/papers/Kadambi_Polarized_3D_High-Quality_ICCV_2015_paper.pdf).

[Interactive workbench](https://harsh23kashyap.github.io/angle-budget/) · [Protocol](PROTOCOL.md) · [Reading notes](READING_NOTES.md)

## Finding

In the registered matched-model setting (noise σ = 0.02, degree of polarization 0.2), choosing three angles from 220 candidates reduced mean axial-angle error by 0.092063° against a stronger optimized balanced three-frame control. Five authored profiles improved, seven tied and none worsened. The paired profile-bootstrap interval for planned-minus-control error was −0.172304° to −0.023697°; this is conditional on twelve authored profiles.

The planner was worse in 41 of 288 broader settings. Its linearized variance objective does not guarantee a finite-noise error gain. Each policy uses exactly three observations and the same three-coefficient estimator; with three observations, weighted and unweighted solutions coincide.

## What was run

Twelve authored relative-noise profiles, twelve allowed angles, 2,640 design calculations, 288 noise/polarization/gain settings and 1,327,104 phase fits. Potential-angle noise is shared for paired simulation comparisons; it is not a physical twelve-frame acquisition. Negative Gaussian observations and nonphysical coefficient fits remain in the saved outcomes.

An independent cofactor implementation checks every design, estimate, aggregate and bootstrap calculation. A fresh full run reproduced all four output files byte for byte. Ten original scientific files are protected by `EVIDENCE_SEAL.json`.

## Application

Compare equal-budget plans, inspect phase-specific errors and a source-bound saved realization, review all 220 criteria, save a local note and export a review or twelve-row simulation plan. The export is a simulation artifact, not a camera-ready calibration or device command.

## Reproduce

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 .venv/bin/python study/check.py
.venv/bin/python study/check_seals.py
node study/check_site.mjs
# Optional full fresh simulation, preserving the first run:
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 .venv/bin/python study/run.py results/fresh
```

The recorded environment was Python 3.14.7, NumPy 2.4.2 on one CPU thread. No model service or GPU was used. Serve `website/` with a local HTTP server to use the app.

## Scope and sources

This extends the paper’s sinusoidal measurement equation only. The original project page returned 404; its implementation, capture data and supplement were not obtained. No normal disambiguation, graph cuts, refractive correction, integration, depth fusion, laser-scanner comparison or full original-pipeline reproduction was performed. The noise profiles are authored rather than measured calibrations. Hardware benefit, generalization and the original depth claims are not established here.

The paper is cited, not redistributed. This repository contains independent implementation and authored simulation evidence. No affiliation or endorsement is implied. See `LOCAL_QA.md` for browser checks and remaining manual gaps.
