// Runs the skill's C# behaviour tree and utility AI code and checks it.
using System;
using System.Collections.Generic;

if (args.Length > 0 && args[0] == "--trace")
{
    // Guard patrols for 3 s, then the player appears at x=8 for 3 s.
    var tg = new GuardAgent(new[] { new Vector2(0, 0), new Vector2(5, 0) });
    var tp = new Dummy();
    var pos = new Vector2(0, 0);
    var tbb = typeof(GuardAgent).GetField("_bb", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance)!.GetValue(tg) as Blackboard;
    for (int i = 0; i < 120; i++)
    {
        bool sees = i >= 60;
        tg.Update(0.05f, new PerceptionResult { SelfPos = pos, PlayerPos = new Vector2(8, 0), SeesPlayer = sees, Player = tp });
        pos = tbb.Get("position", pos);
        Console.WriteLine($"TRACE {i * 0.05f:0.00} {pos.x:0.###} {(sees ? 1 : 0)} {tp.Hits}");
    }
    return 0;
}

int passed = 0, failed = 0;
void Check(string name, bool ok, string detail = "")
{
    if (ok) { passed++; Console.WriteLine($"PASS {name}"); }
    else { failed++; Console.WriteLine($"FAIL {name}: {detail}"); }
}

// Leaf that returns a scripted sequence of statuses and counts ticks/resets.
Scripted S(params Status[] s) => new Scripted(s);

// Blackboard.
var bb = new Blackboard();
bb.Set("hp", 5);
Check("blackboard returns typed values and a fallback for a missing or wrong type",
    bb.Get<int>("hp") == 5 && bb.Get("missing", 7) == 7 && bb.Get("hp", "no") == "no");

// Sequence / Selector with memory.
var a = S(Status.Running, Status.Success); var b = S(Status.Success);
var seq = new Sequence().Add(a).Add(b);
var r1 = seq.Tick(bb, 0.1f); var r2 = seq.Tick(bb, 0.1f);
Check("Sequence resumes at the Running child and succeeds when all succeed",
    r1 == Status.Running && r2 == Status.Success && a.Ticks == 2 && b.Ticks == 1);
var f = S(Status.Failure); var g = S(Status.Success);
Check("Sequence stops at the first failure", new Sequence().Add(f).Add(g).Tick(bb, 0) == Status.Failure && g.Ticks == 0);
var sf = S(Status.Failure); var ss = S(Status.Success); var sn = S(Status.Success);
Check("Selector returns the first success and skips the rest",
    new Selector().Add(sf).Add(ss).Add(sn).Tick(bb, 0) == Status.Success && sn.Ticks == 0);

// Reactive selector preempts and resets the lower branch.
bool see = false;
var low = S(Status.Running);
var rsel = new ReactiveSelector().Add(new Condition(_ => see)).Add(low);
rsel.Tick(bb, 0); see = true; var pre = rsel.Tick(bb, 0);
Check("ReactiveSelector lets a higher-priority branch preempt and resets the running one",
    pre == Status.Success && low.Resets == 1);

// Reactive sequence aborts its running child when a guard fails.
bool guard = true;
var work = S(Status.Running);
var rseq = new ReactiveSequence().Add(new Condition(_ => guard)).Add(work);
rseq.Tick(bb, 0); guard = false; var ab = rseq.Tick(bb, 0);
Check("ReactiveSequence aborts the running child when an earlier condition fails",
    ab == Status.Failure && work.Resets == 1);

// Parallel policies.
var p1 = new Parallel(ParallelPolicy.RequireOne, ParallelPolicy.RequireAll).Add(S(Status.Running, Status.Success)).Add(S(Status.Running));
var pa = p1.Tick(bb, 0); var pb = p1.Tick(bb, 0);
Check("Parallel RequireOne succeeds when one child succeeds", pa == Status.Running && pb == Status.Success);
var p2 = new Parallel(ParallelPolicy.RequireAll, ParallelPolicy.RequireOne).Add(S(Status.Success)).Add(S(Status.Failure));
Check("Parallel fails on one failure with failure policy RequireOne", p2.Tick(bb, 0) == Status.Failure);

// Decorators.
Check("Inverter flips Success and Failure", new Inverter().Wrap(S(Status.Success)).Tick(bb, 0) == Status.Failure);
Check("ForceSuccess swallows failure", new ForceSuccess().Wrap(S(Status.Failure)).Tick(bb, 0) == Status.Success);
var rep = S(Status.Success);
var repeat = new Repeat(3).Wrap(rep);
var rs = new List<Status> { repeat.Tick(bb, 0), repeat.Tick(bb, 0), repeat.Tick(bb, 0) };
Check("Repeat(3) runs the child three times, then succeeds",
    rs[0] == Status.Running && rs[1] == Status.Running && rs[2] == Status.Success && rep.Ticks == 3);
var hits = new Dummy();
var cbb = new Blackboard(); cbb.Set("target", (IDamageable)hits); cbb.Set("time", 0f);
var cd = new Cooldown(0.8f).Wrap(new AttackTarget());
var c0 = cd.Tick(cbb, 0); cbb.Set("time", 0.5f); var c1 = cd.Tick(cbb, 0);
cd.Reset(); var c1b = cd.Tick(cbb, 0); cbb.Set("time", 0.81f); var c2 = cd.Tick(cbb, 0);
Check("Cooldown blocks a second attack within 0.8 s, even after a branch Reset",
    c0 == Status.Success && c1 == Status.Failure && c1b == Status.Failure && c2 == Status.Success && hits.Hits == 2);
var w = new Wait(0.3f);
var ws = new[] { w.Tick(bb, 0.1f), w.Tick(bb, 0.1f), w.Tick(bb, 0.1f) };
Check("Wait runs for its duration, then succeeds", ws[0] == Status.Running && ws[2] == Status.Success);

// Move and sight leaves.
var mb = new Blackboard(); mb.Set("position", new Vector2(0, 0)); mb.Set("targetPos", new Vector2(10, 0));
var mv = new MoveToTarget(5f, 0.5f);
int steps = 0; while (mv.Tick(mb, 0.1f) == Status.Running && steps < 100) steps++;
Check("MoveToTarget arrives within the arrive radius in about distance/speed",
    (mb.Get<Vector2>("targetPos") - mb.Get<Vector2>("position")).magnitude <= 0.5f && steps >= 18 && steps <= 20, $"{steps} steps");
Check("CanSeeTarget uses the squared range", new CanSeeTarget(12f).Tick(mb, 0) == Status.Success);

// The guard from the practical examples: patrols, chases, attacks at a cooldown.
var route = new[] { new Vector2(0, 0), new Vector2(5, 0) };
var guardAgent = new GuardAgent(route);
var player = new Dummy();
var self = new Vector2(0, 0);
for (int i = 0; i < 30; i++) guardAgent.Update(0.05f, new PerceptionResult { SelfPos = self, SeesPlayer = false });
var far = new PerceptionResult { SelfPos = new Vector2(0, 0), PlayerPos = new Vector2(1, 0), SeesPlayer = true, Player = player };
for (int i = 0; i < 40; i++) guardAgent.Update(0.05f, far);   // 2 s at 10 Hz decisions
Check("GuardAgent attacks a visible player in range, rate-limited by the 0.8 s cooldown",
    player.Hits >= 2 && player.Hits <= 3, $"{player.Hits} hits in 2 s");

// Utility curves.
Check("curves map 0..1 to 0..1 at the ends",
    Curves.Linear(0) == 0 && Curves.Linear(1) == 1 && Curves.Smoothstep(0.5f) == 0.5f && Curves.Quadratic(0.5f) == 0.25f);
Check("Sigmoid crosses 0.5 at mid", MathF.Abs(Curves.Sigmoid(0.4f, 8f, 0.4f) - 0.5f) < 1e-4);
Check("InverseLerp01 handles inverted ranges (near = 1)", Curves.InverseLerp01(2f, 20f, 2f) == 1f && Curves.InverseLerp01(20f, 20f, 2f) == 0f);
Check("Exponential reaches 0 and 1 at the ends", MathF.Abs(Curves.Exponential(0f)) < 1e-6 && MathF.Abs(Curves.Exponential(1f) - 1f) < 1e-5);
Check("compensation keeps a 0 as a veto and lifts multi-factor scores",
    Curves.Compensate(0f, 3) == 0f && Curves.Compensate(0.5f * 0.5f, 2) > 0.25f);
var (prox, hp) = Snippets.UtilityConsiderations();
var ub = new Blackboard(); ub.Set("distToPlayer", 2f); ub.Set("health01", 1f);
Check("the proximity consideration is 1 at 2 m", MathF.Abs(prox.Evaluate(ub) - 1f) < 1e-6);

// Villager brain: picks the right need, sticks with near-ties.
var brain = Villager.BuildVillagerBrain();
var vb = new Blackboard();
void Set(float hunger, float food, float fatigue, float night, float lonely, float friends, float day)
{ vb.Set("hunger01", hunger); vb.Set("food01", food); vb.Set("fatigue01", fatigue); vb.Set("night01", night);
  vb.Set("loneliness01", lonely); vb.Set("friendsNear01", friends); vb.Set("day01", day); }
Set(0.9f, 1f, 0.2f, 0f, 0.1f, 0f, 1f); Villager.UpdateVillager(brain, vb); var hungry = Villager.Last;
Set(0.1f, 1f, 0.95f, 1f, 0.1f, 0f, 0f); Villager.UpdateVillager(brain, vb); var tired = Villager.Last;
Check("a hungry villager eats and a tired one at night sleeps", hungry == "Eat" && tired == "Sleep", $"{hungry}, {tired}");
var e2 = new UtilityEvaluator()
    .Add(new UtilityAction("A") { Weight = 0.50f })
    .Add(new UtilityAction("B") { Weight = 0.52f });
var first = e2.SelectBest(new Blackboard(), 0.05f).Name;
var e3 = new UtilityEvaluator();
var aa = new UtilityAction("A") { Weight = 0.50f }; var bbAct = new UtilityAction("B") { Weight = 0.52f };
e3.Add(aa).Add(bbAct);
e3.SelectBest(new Blackboard(), 0f);              // picks B
bbAct.Weight = 0.49f; aa.Weight = 0.50f;
var held = e3.SelectBest(new Blackboard(), 0.05f).Name;
Check("hysteresis keeps the current action through a small dip", first == "B" && held == "B", $"{first}, {held}");
var rng = new Random(3);
var soft = new UtilityEvaluator().Add(new UtilityAction("Hi") { Weight = 1f }).Add(new UtilityAction("Lo") { Weight = 0.9f });
int hi = 0; for (int i = 0; i < 1000; i++) if (soft.SelectSoftmax(new Blackboard(), rng, 0.2f).Name == "Hi") hi++;
Check("softmax picks the higher score more often but not always", hi > 550 && hi < 750, $"{hi}/1000");
var tiny = new UtilityEvaluator().Add(new UtilityAction("Hi") { Weight = 1f }).Add(new UtilityAction("Lo") { Weight = 0.5f });
Check("softmax with temperature 0.0001 does not overflow", tiny.SelectSoftmax(new Blackboard(), rng, 0.0001f).Name == "Hi");

// Hybrid: BT decides to engage, utility picks melee vs ranged.
var hbb = new Blackboard();
var hybrid = Snippets.Hybrid(route, hbb);
hbb.Set("position", new Vector2(0, 0)); hbb.Set("targetPos", new Vector2(1, 0)); hbb.Set("distToPlayer", 1f); hbb.Set("ammo01", 1f);
hybrid.Tick(0.1f); var close = hbb.Get("did", "");
hbb.Set("targetPos", new Vector2(10, 0)); hbb.Set("distToPlayer", 10f);
hybrid.Tick(0.1f); var farChoice = hbb.Get("did", "");
Check("hybrid tree picks melee up close and ranged at 10 m", close == "melee" && farChoice == "ranged", $"{close}, {farChoice}");
var core = Snippets.CoreAssembly(route, new Blackboard());
Check("the core reference's fluent assembly builds and ticks", core.Tick(0.1f) == Status.Running);

Console.WriteLine($"RESULT {passed}/{passed + failed}");
return failed == 0 ? 0 : 1;

sealed class Scripted : Leaf
{
    private readonly Status[] _s; private int _i;
    public int Ticks, Resets;
    public Scripted(Status[] s) => _s = s;
    public override Status Tick(Blackboard bb, float dt) { Ticks++; return _s[Math.Min(_i++, _s.Length - 1)]; }
    public override void Reset() { Resets++; _i = 0; }
}
