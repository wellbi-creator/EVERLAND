import Phaser from 'phaser';

type ResourceNode = { sprite: Phaser.GameObjects.Container; kind: 'wood' | 'stone'; x: number; y: number; amount: number };

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Container;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private nodes: ResourceNode[] = [];
  private joystick = { x: 0, y: 0 };
  wood = 0;
  stone = 0;
  private worldWidth = 2400;
  private worldHeight = 1800;

  constructor() { super('WorldScene'); }

  create() {
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.drawWorld();
    this.createResources();
    this.createPlayer();
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,E') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.on('keydown-E', () => this.gatherNearby());
    window.addEventListener('everland:joystick', ((event: Event) => {
      this.joystick = (event as CustomEvent).detail;
    }) as EventListener);
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) this.tryGatherAt(pointer.worldX, pointer.worldY);
    });
  }

  private drawWorld() {
    const g = this.add.graphics();
    g.fillStyle(0x789b55, 1).fillRect(0, 0, this.worldWidth, this.worldHeight);
    // Subtle pixel-like grass patches.
    for (let i = 0; i < 850; i++) {
      const x = Phaser.Math.Between(0, this.worldWidth);
      const y = Phaser.Math.Between(0, this.worldHeight);
      g.fillStyle(i % 3 === 0 ? 0x6f914e : 0x82a85c, 0.65);
      g.fillRect(x, y, Phaser.Math.Between(3, 10), Phaser.Math.Between(3, 8));
    }
    // Winding dirt trail.
    g.lineStyle(42, 0xb99a68, 1);
    g.beginPath();
    g.moveTo(0, 950); g.lineTo(420, 900); g.lineTo(780, 1030); g.lineTo(1180, 970);
    g.lineTo(1530, 760); g.lineTo(1900, 810); g.lineTo(2400, 680);
    g.strokePath();
    g.lineStyle(4, 0x9b7d53, 0.7);
    g.beginPath();
    g.moveTo(0, 950); g.lineTo(420, 900); g.lineTo(780, 1030); g.lineTo(1180, 970);
    g.lineTo(1530, 760); g.lineTo(1900, 810); g.lineTo(2400, 680);
    g.strokePath();
    this.createHouse(570, 620, 0x8e6043);
    this.createHouse(730, 650, 0x9d704b);
    this.createHouse(650, 790, 0x79523e);
    this.add.text(650, 520, 'ТИХАЯ ДЕРЕВНЯ', { fontFamily: 'monospace', fontSize: '24px', color: '#f5edcf', stroke: '#34432c', strokeThickness: 5 }).setOrigin(0.5);
    this.add.text(1200, 1120, 'Исследуй мир…', { fontFamily: 'monospace', fontSize: '20px', color: '#eaf2d8', stroke: '#3c5635', strokeThickness: 4 }).setOrigin(0.5);
  }

  private createHouse(x: number, y: number, roofColor: number) {
    const house = this.add.container(x, y);
    const shadow = this.add.ellipse(0, 27, 150, 34, 0x34452c, 0.25);
    const body = this.add.rectangle(0, 0, 112, 82, 0xd5bd8b).setStrokeStyle(4, 0x624b38);
    const roof = this.add.triangle(0, -55, -76, 35, 76, 35, roofColor).setStrokeStyle(4, 0x573d30);
    const door = this.add.rectangle(0, 22, 23, 42, 0x62432e);
    const window1 = this.add.rectangle(-34, -8, 19, 19, 0x8dc5c1).setStrokeStyle(3, 0x624b38);
    const window2 = this.add.rectangle(34, -8, 19, 19, 0x8dc5c1).setStrokeStyle(3, 0x624b38);
    house.add([shadow, body, roof, door, window1, window2]);
    house.setDepth(y + 50);
  }

  private createResources() {
    for (let i = 0; i < 38; i++) {
      const x = Phaser.Math.Between(120, this.worldWidth - 120);
      const y = Phaser.Math.Between(120, this.worldHeight - 120);
      if (Phaser.Math.Distance.Between(x, y, 650, 700) < 230) continue;
      const kind = Math.random() > 0.32 ? 'wood' : 'stone';
      const node = this.add.container(x, y);
      if (kind === 'wood') {
        node.add([this.add.ellipse(0, 22, 54, 18, 0x3e5934), this.add.rectangle(0, 5, 15, 54, 0x765034), this.add.circle(0, -23, 28, 0x315e38), this.add.circle(-18, -12, 19, 0x3e7540), this.add.circle(17, -10, 20, 0x477f42)]);
      } else {
        node.add([this.add.ellipse(0, 17, 58, 18, 0x3e5934), this.add.polygon(0, -8, [ -27, 12, -20, -14, 0, -30, 25, -12, 29, 13 ], 0x89969a).setStrokeStyle(3, 0x5b686b)]);
      }
      node.setSize(60, 70).setDepth(y + 20);
      this.nodes.push({ sprite: node, kind, x, y, amount: kind === 'wood' ? 3 : 2 });
    }
  }

  private createPlayer() {
    this.player = this.add.container(650, 900);
    const shadow = this.add.ellipse(0, 17, 30, 12, 0x263a25, 0.4);
    const legs = this.add.rectangle(0, 10, 16, 16, 0x493d32);
    const body = this.add.rectangle(0, -5, 25, 27, 0x3f79a0).setStrokeStyle(2, 0x24485b);
    const head = this.add.circle(0, -25, 11, 0xe7bd91).setStrokeStyle(2, 0x805b43);
    const hair = this.add.rectangle(0, -34, 18, 7, 0x49372b);
    this.player.add([shadow, legs, body, head, hair]);
    this.player.setSize(28, 42).setDepth(950);
  }

  update(_time: number, delta: number) {
    const speed = 230;
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    const up = this.cursors.up.isDown || this.keys.W.isDown;
    const down = this.cursors.down.isDown || this.keys.S.isDown;
    let dx = Number(right) - Number(left) + this.joystick.x;
    let dy = Number(down) - Number(up) + this.joystick.y;
    const length = Math.hypot(dx, dy);
    if (length > 1) { dx /= length; dy /= length; }
    this.player.x = Phaser.Math.Clamp(this.player.x + dx * speed * delta / 1000, 30, this.worldWidth - 30);
    this.player.y = Phaser.Math.Clamp(this.player.y + dy * speed * delta / 1000, 30, this.worldHeight - 30);
    this.player.setDepth(this.player.y + 30);
  }

  gatherNearby() {
    const target = this.nodes
      .filter((node) => node.amount > 0 && Phaser.Math.Distance.Between(this.player.x, this.player.y, node.x, node.y) < 105)
      .sort((a, b) => Phaser.Math.Distance.Between(this.player.x, this.player.y, a.x, a.y) - Phaser.Math.Distance.Between(this.player.x, this.player.y, b.x, b.y))[0];
    if (!target) {
      document.querySelector('#hint')!.textContent = 'Рядом нет ресурсов — найди дерево или камень';
      return;
    }
    target.amount--;
    if (target.kind === 'wood') this.wood++;
    else this.stone++;
    if (target.amount === 0) {
      target.sprite.destroy();
      this.nodes = this.nodes.filter((node) => node !== target);
    } else {
      target.sprite.setAlpha(0.72);
    }
    document.querySelector('#hint')!.textContent = target.kind === 'wood' ? 'Ты собрал дерево!' : 'Ты добыл камень!';
    window.dispatchEvent(new Event('everland:resources'));
  }

  private tryGatherAt(x: number, y: number) {
    const nearby = this.nodes.find((node) => node.amount > 0 && Phaser.Math.Distance.Between(x, y, node.x, node.y) < 65);
    if (nearby && Phaser.Math.Distance.Between(this.player.x, this.player.y, nearby.x, nearby.y) < 130) this.gatherNearby();
  }
}
