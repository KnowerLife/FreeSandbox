# 目标与设计
targetFinish: playable-whitebox
buildStage: whitebox
buildPath: custom

# 必须保真
experienceProfile: lantern-carry

# 运行
targetPlatform: desktop
targetRuntime: python-3.13
testedRuntime: python-3.13
engine: pygame
engineVersion: NOT_AVAILABLE: no pinned build
runtimeVersion: 3.13.0
packageManager: none
install: NONE
buildOrExport: NONE
start: python main.py
modelCheck: python check_light.py
verify: NOT_APPLICABLE
owner: design owner
evidence: build/evidence/whitebox_light.txt

# 限制
none
