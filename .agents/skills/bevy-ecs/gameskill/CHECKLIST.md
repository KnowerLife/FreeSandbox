# Bevy ECS: self-check / 自检清单

- [ ] 移动乘 time.delta_secs()，不要假设固定帧时间 / Multiply motion by time.delta_secs(); never assume a fixed frame time
- [ ] 同一个 system 里两个 Query 写同一组件会 panic，用 With/Without 或 ParamSet 分开 / Two queries writing the same component panic; make them disjoint with With/Without or ParamSet
- [ ] Commands 是延迟的，同一帧后面的 system 才看得到新实体 / Commands are deferred; a later system in the same frame sees the new entity
- [ ] Resource 已经继承 Component，只 derive Resource，不要两个都 derive / Resource extends Component; derive Resource alone
- [ ] 需要顺序就用 .chain() 或显式约束，不要靠默认并行顺序 / Enforce order with .chain() or explicit constraints; don't rely on default parallel order
