# 目标与设计
targetFinish: shippable
buildStage: production
buildPath: custom

# 必须保真
experienceProfile: lantern-carry

# 最小实现与复现
max_risk: none

# 运行
targetPlatform: desktop
targetRuntime: python-3.13
testedRuntime: python-3.13
engine: pygame
engineVersion: 2.5.0
runtimeVersion: 3.13.0
packageManager: none
install: NONE
buildOrExport: NONE
start: python main.py
modelCheck: NONE
verify: python verify.py
owner: game-qa
evidence: qa/verification.json

# 限制
none
