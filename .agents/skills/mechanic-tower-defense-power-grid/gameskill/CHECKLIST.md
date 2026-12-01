# Tower Defense Power Grid (relays, light beam, night): self-check / 自检清单

- [ ] 卖掉中继后，下游的塔立刻停火，并提示断电 / Selling a relay stops the towers behind it at once and shows a brownout
- [ ] 新建的塔不会让已有的塔断电 / Building a new tower never switches off an existing one
- [ ] 塔不会把电转发给别的塔 / Towers never pass power on
- [ ] 光束的增伤和减速用同一个范围判断 / The beam's damage bonus and slow use the same in-spot test
- [ ] 夜里画面上看不见的敌人，塔也打不到 / At night, enemies you cannot see are enemies no tower can shoot
- [ ] npm test 和 npm run test:browser 都通过 / npm test and npm run test:browser pass
