using Godot;

public partial class Health : Node
{
    [Export] public int MaxHealth = 100;

    [Signal] public delegate void HealthChangedEventHandler(int current, int max);
    [Signal] public delegate void DiedEventHandler();

    private int _current;
    private bool _dead;

    public int Current => _current;
    public int Max => MaxHealth;

    public override void _Ready()
    {
        _current = MaxHealth;
    }

    public void TakeDamage(int amount)
    {
        if (amount <= 0 || _dead) return;
        _current = Mathf.Max(_current - amount, 0);
        EmitSignal(SignalName.HealthChanged, _current, MaxHealth);
        if (_current == 0 && !_dead)
        {
            _dead = true;
            EmitSignal(SignalName.Died);
        }
    }

    public void Heal(int amount)
    {
        if (amount <= 0) return;
        _current = Mathf.Min(_current + amount, MaxHealth);
        EmitSignal(SignalName.HealthChanged, _current, MaxHealth);
    }
}
