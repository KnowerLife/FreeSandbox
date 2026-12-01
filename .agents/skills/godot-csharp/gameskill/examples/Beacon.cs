using Godot;

public partial class Beacon : Node2D
{
    [Export] public float PulseSpeed = 2.0f;

    private Health _health = null!;
    private float _accum;

    public float Accum => _accum;

    public override void _Ready()
    {
        _health = GetNode<Health>("Health");
    }

    public override void _Process(double delta)
    {
        _accum += (float)delta;
        QueueRedraw();
    }

    public override void _Draw()
    {
        float t = 0.5f + 0.5f * Mathf.Sin(_accum * PulseSpeed);
        DrawCircle(Vector2.Zero, 10f + 4f * t, new Color(1f, 0.8f, 0.2f));
        float frac = _health != null && _health.Max > 0 ? (float)_health.Current / _health.Max : 0f;
        var bg = new Rect2(-16, 16, 32, 4);
        DrawRect(bg, new Color(0.2f, 0.2f, 0.2f));
        DrawRect(new Rect2(-16, 16, 32 * frac, 4), new Color(0.2f, 0.9f, 0.3f));
    }
}
