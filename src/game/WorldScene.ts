import Phaser from 'phaser';

type ResourceNode = { sprite: Phaser.GameObjects.Container; kind: 'wood' | 'stone'; x: number; y: number; amount: number };

export class WorldScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Container;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private isChopping = false;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private nodes: ResourceNode[] = [];
  private houseColliders: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  private hintEvent?: Phaser.Time.TimerEvent;
  private joystick = { x: 0, y: 0 };
  private touchOrigin: { x: number; y: number; worldX: number; worldY: number } | null = null;
  private touchMoved = false;
  private moveTime = 0;
  private facing = 1;
  wood = 0;
  stone = 0;
  private worldWidth = 3000;
  private worldHeight = 2100;

  constructor() { super('WorldScene'); }

  create() {
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.houseColliders = [];
    this.drawWorld();
    this.createResources();
    this.createPlayer();
    this.cameras.main.startFollow(this.playerSprite, true, 0.1, 0.1);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,E') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.on('keydown-E', () => this.gatherNearby());
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.touchOrigin = { x: pointer.x, y: pointer.y, worldX: pointer.worldX, worldY: pointer.worldY };
      this.touchMoved = false;
      this.joystick = { x: 0, y: 0 };
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown || !this.touchOrigin) return;
      const dx = pointer.x - this.touchOrigin.x;
      const dy = pointer.y - this.touchOrigin.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 12) this.touchMoved = true;
      if (this.touchMoved) {
        const magnitude = Math.min(1, distance / 58);
        this.joystick = { x: distance ? (dx / distance) * magnitude : 0, y: distance ? (dy / distance) * magnitude : 0 };
      }
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.touchOrigin && !this.touchMoved) this.tryGatherAt(pointer.worldX, pointer.worldY);
      this.touchOrigin = null;
      this.joystick = { x: 0, y: 0 };
    });
    this.input.on('pointerupoutside', () => {
      this.touchOrigin = null;
      this.joystick = { x: 0, y: 0 };
    });
  }

  private drawWorld() {
    const g = this.add.graphics();
    g.fillStyle(0x668d4d, 1).fillRect(0, 0, this.worldWidth, this.worldHeight);

    // Textured grass tiles with subtle variation.
    for (let y = 0; y < this.worldHeight; y += 48) {
      for (let x = 0; x < this.worldWidth; x += 48) {
        const seed = (x * 17 + y * 31) % 11;
        g.fillStyle(seed < 3 ? 0x709a53 : seed > 8 ? 0x5f8548 : 0x6a914d, 1);
        g.fillRect(x, y, 48, 48);
        g.fillStyle(0x91b567, 0.18);
        g.fillRect(x + 7 + seed, y + 9, 3, 8);
        g.fillRect(x + 29, y + 25 + seed % 8, 3, 6);
        if (seed % 4 === 0) {
          g.fillStyle(0xb9c66e, 0.7);
          g.fillRect(x + 17, y + 15, 3, 3);
          g.fillRect(x + 20, y + 18, 3, 3);
        }
      }
    }

    // Quiet pond with layered shoreline.
    g.fillStyle(0x3f6744, 0.45).fillEllipse(2240, 520, 610, 350);
    g.fillStyle(0xd0bd7d, 1).fillEllipse(2240, 505, 560, 300);
    g.fillStyle(0x4c9eaa, 1).fillEllipse(2240, 493, 520, 270);
    g.fillStyle(0x70c0c0, 0.6).fillEllipse(2200, 450, 300, 65);
    g.fillStyle(0xb4e0c8, 0.55).fillEllipse(2300, 525, 150, 18);
    g.fillStyle(0x3c777b, 0.55).fillEllipse(2370, 485, 70, 13);

    // The village square is kept clear of the old full-width road stripes.

    // Village square.
    g.fillStyle(0xbda477, 1).fillRoundedRect(470, 560, 720, 470, 28);
    g.lineStyle(7, 0x806947, 0.65).strokeRoundedRect(470, 560, 720, 470, 28);
    for (let i = 0; i < 38; i++) {
      const x = 490 + (i * 83) % 670;
      const y = 580 + (i * 47) % 420;
      g.fillStyle(i % 2 ? 0x9d895f : 0xd1bb8d, 0.5).fillRect(x, y, 17, 7);
    }

    this.createHouse(620, 670, 0x9d543e, 'Домик у площади');
    this.createHouse(1010, 650, 0x5e7180, 'Дом старосты');
    this.createHouse(840, 890, 0x9a7848, 'Мастерская');

    // Well in the village square.
    const well = this.add.container(820, 720);
    well.add([
      this.add.ellipse(0, 18, 100, 26, 0x68553b, 0.35),
      this.add.ellipse(0, 0, 68, 34, 0x8c8a77).setStrokeStyle(5, 0x514f46),
      this.add.ellipse(0, -4, 45, 20, 0x315c63),
      this.add.rectangle(-34, -42, 8, 66, 0x67452e),
      this.add.rectangle(34, -42, 8, 66, 0x67452e),
      this.add.rectangle(0, -75, 78, 9, 0x67452e),
      this.add.triangle(0, -81, -48, 20, 48, 20, 0x9c5c3c),
    ]);
    well.setDepth(760);

    // Flower beds, lanterns and signposts.
    for (let i = 0; i < 26; i++) {
      const x = 360 + (i * 137) % 1050;
      const y = 470 + (i * 91) % 650;
      if (x > 500 && x < 1170 && y > 550 && y < 1030) continue;
      this.createFlower(x, y, i % 3);
    }
    this.createLantern(480, 1050);
    this.createLantern(1190, 900);
    this.createSign(1320, 890);
    this.createVillageLife();

    // Forest framing the village.
    for (let i = 0; i < 125; i++) {
      const x = (i * 193 + 70) % this.worldWidth;
      const y = (i * 127 + 90) % this.worldHeight;
      const inStarterSafeZone = Phaser.Math.Distance.Between(x, y, 830, 800) < 590;
      const nearPond = Phaser.Math.Distance.Between(x, y, 2240, 500) < 330;
      if (!inStarterSafeZone && !nearPond && Phaser.Math.Distance.Between(x, y, 650, 1150) > 180) this.createSceneryTree(x, y, i % 4);
    }

    this.add.text(830, 485, 'ТИХАЯ ДЕРЕВНЯ', {
      fontFamily: 'monospace', fontSize: '30px', color: '#fff2cf',
      stroke: '#405638', strokeThickness: 7, shadow: { offsetX: 2, offsetY: 4, color: '#263b2b', blur: 0, fill: true },
    }).setOrigin(0.5).setDepth(1200);
    this.add.text(2240, 300, 'ОЗЕРО ЛЕСНЫХ ОТРАЖЕНИЙ', {
      fontFamily: 'monospace', fontSize: '18px', color: '#e3f3d9', stroke: '#315b51', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(100);
    this.add.text(1750, 1260, 'ЛЕСНАЯ ТРОПА', {
      fontFamily: 'monospace', fontSize: '18px', color: '#f5e5bb', stroke: '#65543b', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(100);
  }


  private createVillageLife() {
    // Worn stone footpath leading from the square toward the forest.
    for (let i = 0; i < 32; i++) {
      const x = 1190 + i * 14 + Math.sin(i * 0.8) * 20;
      const y = 880 + i * 5 + Math.sin(i * 0.53) * 32;
      this.add.ellipse(x, y, 15 + (i % 3) * 3, 8, i % 2 ? 0xb9aa83 : 0x8e8061, 0.78)
        .setRotation(Math.sin(i) * 0.3).setDepth(y + 1);
    }

    // Market stall with produce and a striped cloth canopy.
    const stall = this.add.container(1120, 880);
    stall.add([
      this.add.ellipse(0, 38, 150, 28, 0x263b29, 0.28),
      this.add.rectangle(-48, 4, 8, 70, 0x765034),
      this.add.rectangle(48, 4, 8, 70, 0x765034),
      this.add.rectangle(0, -30, 116, 10, 0x765034),
      this.add.rectangle(0, -45, 126, 28, 0xb35f45).setStrokeStyle(3, 0x6a4432),
      this.add.rectangle(-31, -45, 28, 28, 0xd8b16b),
      this.add.rectangle(0, -45, 28, 28, 0xe7d2a0),
      this.add.rectangle(31, -45, 28, 28, 0xb35f45),
      this.add.rectangle(0, 19, 110, 9, 0x8a603c),
      this.add.rectangle(-27, 8, 24, 17, 0x6c8c4d),
      this.add.rectangle(5, 8, 24, 17, 0xc18a4d),
      this.add.rectangle(35, 8, 19, 17, 0x9c5941),
    ]);
    stall.setDepth(915);

    // Vegetable patch and tools beside the workshop.
    const garden = this.add.container(530, 920);
    garden.add([
      this.add.ellipse(0, 23, 174, 28, 0x263b29, 0.25),
      this.add.rectangle(0, 0, 150, 42, 0x765034).setStrokeStyle(4, 0x503b2b),
      this.add.rectangle(0, -3, 136, 30, 0x59462f),
    ]);
    for (let i = 0; i < 7; i++) {
      garden.add(this.add.rectangle(-53 + i * 17, -6, 8, 23, 0x477441));
      garden.add(this.add.circle(-53 + i * 17, -16, 5, i % 2 ? 0xd7b85f : 0x9bba65));
    }
    garden.setDepth(940);

    // Campfire with gently animated flames.
    const fire = this.add.container(760, 1000);
    fire.add([
      this.add.ellipse(0, 18, 88, 24, 0x263b29, 0.3),
      this.add.ellipse(0, 7, 62, 24, 0x74634a).setStrokeStyle(4, 0x4c4638),
      this.add.rectangle(0, 0, 48, 8, 0x765034).setRotation(0.35),
      this.add.rectangle(0, 0, 48, 8, 0x8b5a35).setRotation(-0.35),
    ]);
    const flame = this.add.triangle(0, -16, -12, 22, 12, 22, 0, 0xf0a34d);
    const core = this.add.triangle(0, -10, -6, 14, 6, 14, 0, 0xffdf83);
    fire.add([flame, core]);
    fire.setDepth(1030);
    this.tweens.add({ targets: [flame, core], scaleX: 0.82, scaleY: 1.13, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: flame, angle: { from: -5, to: 5 }, duration: 560, yoyo: true, repeat: -1 });

    // Bench, barrels and a small woodpile add lived-in details.
    const bench = this.add.container(1030, 1010);
    bench.add([
      this.add.ellipse(0, 18, 92, 18, 0x263b29, 0.25),
      this.add.rectangle(0, -2, 82, 12, 0x9a7048).setStrokeStyle(2, 0x60452f),
      this.add.rectangle(-29, 11, 7, 26, 0x67472f),
      this.add.rectangle(29, 11, 7, 26, 0x67472f),
      this.add.rectangle(0, -18, 82, 8, 0x765034),
    ]);
    bench.setDepth(1030);
    for (let i = 0; i < 3; i++) {
      const barrel = this.add.container(1170 + i * 28, 1010 + (i % 2) * 7);
      barrel.add([
        this.add.ellipse(0, 14, 26, 9, 0x263b29, 0.22),
        this.add.rectangle(0, 0, 22, 31, 0x94613a).setStrokeStyle(2, 0x543a2a),
        this.add.rectangle(0, -10, 25, 4, 0x59442f),
        this.add.rectangle(0, 10, 25, 4, 0x59442f),
      ]);
      barrel.setDepth(1020 + i);
    }

    // Three villagers with subtle idle movement; tapping them gives a greeting.
    const villagers: Array<[number, number, number, string]> = [
      [570, 780, 0xc46f4c, 'Торговец'],
      [1090, 770, 0x668d9a, 'Житель'],
      [900, 1010, 0x8d79a8, 'Путник'],
    ];
    for (const [x, y, tunic, role] of villagers) {
      const npc = this.add.container(x, y);
      npc.add([
        this.add.ellipse(0, 22, 34, 10, 0x263b29, 0.3),
        this.add.rectangle(-6, 12, 8, 17, 0x3e4938),
        this.add.rectangle(6, 12, 8, 17, 0x3e4938),
        this.add.rectangle(0, -1, 24, 25, tunic).setStrokeStyle(2, 0x493b2c),
        this.add.rectangle(0, -21, 19, 18, 0xe0ad7d).setStrokeStyle(2, 0x75513b),
        this.add.rectangle(0, -32, 23, 7, 0x59402e),
        this.add.rectangle(-3, -21, 2, 3, 0x30251e),
        this.add.rectangle(4, -21, 2, 3, 0x30251e),
      ]);
      npc.setDepth(y + 25);
      this.tweens.add({ targets: npc, y: y - 2, duration: 1400 + (x % 3) * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      npc.setInteractive(new Phaser.Geom.Rectangle(-20, -44, 40, 70), Phaser.Geom.Rectangle.Contains);
      npc.on('pointerdown', () => this.showHint(role + ': Добро пожаловать в Тихую деревню'));
      this.add.text(x, y - 54, role, {
        fontFamily: 'monospace', fontSize: '10px', color: '#f5e9c9',
        stroke: '#3e3328', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(y + 30).setAlpha(0.82);
    }
  }

  private createHouse(x: number, y: number, roofColor: number, label: string) {
    const house = this.add.container(x, y);
    const roofDark = Phaser.Display.Color.IntegerToColor(roofColor).darken(25).color;
    const roofLight = Phaser.Display.Color.IntegerToColor(roofColor).lighten(18).color;

    // Ground shadow and stone foundation.
    house.add([
      this.add.ellipse(0, 68, 226, 54, 0x263b29, 0.38),
      this.add.rectangle(0, 52, 174, 18, 0x78634a).setStrokeStyle(3, 0x51402f),
      this.add.rectangle(0, 42, 164, 12, 0xb5a17b),
      // Main timber-and-plaster walls.
      this.add.rectangle(0, 5, 154, 112, 0xd8c49a).setStrokeStyle(5, 0x6b5138),
      this.add.rectangle(-71, 5, 12, 108, 0x79563a),
      this.add.rectangle(71, 5, 12, 108, 0x79563a),
      this.add.rectangle(0, 57, 164, 10, 0x796044),
      // Door and windows.
      this.add.rectangle(-4, 5, 38, 65, 0x65432e).setStrokeStyle(4, 0x493326),
      this.add.rectangle(-4, -26, 48, 8, 0x795337),
      this.add.rectangle(-4, 5, 5, 56, 0x956b42),
      this.add.circle(9, 7, 4, 0xe5bd69),
      this.add.rectangle(-49, -5, 34, 36, 0x8ac7c8).setStrokeStyle(5, 0x684d38),
      this.add.rectangle(47, -5, 34, 36, 0x8ac7c8).setStrokeStyle(5, 0x684d38),
      this.add.rectangle(-49, -5, 4, 34, 0x684d38),
      this.add.rectangle(-49, -5, 32, 4, 0x684d38),
      this.add.rectangle(47, -5, 4, 34, 0x684d38),
      this.add.rectangle(47, -5, 32, 4, 0x684d38),
      // Porch.
      this.add.rectangle(-83, 25, 8, 60, 0x765034),
      this.add.rectangle(83, 25, 8, 60, 0x765034),
      this.add.rectangle(0, -7, 190, 8, 0x765034),
      this.add.rectangle(-4, 47, 62, 7, 0x9a7448),
      // Chimney sits behind the roof.
      this.add.rectangle(54, -119, 22, 65, 0x9a7652).setStrokeStyle(3, 0x61452f),
    ]);

    // One connected gable roof: a single triangular silhouette joined to the wall eaves.
    const roof = this.add.graphics();
    roof.fillStyle(roofDark, 1);
    roof.fillTriangle(-108, -50, 0, -142, 108, -50);
    roof.lineStyle(7, 0x49372c, 1);
    roof.lineBetween(-108, -50, 0, -142);
    roof.lineBetween(0, -142, 108, -50);
    roof.lineBetween(-108, -50, 108, -50);
    // Continuous left and right roof planes meet cleanly at the ridge.
    roof.fillStyle(roofColor, 1);
    roof.fillTriangle(-100, -53, -2, -135, -2, -53);
    roof.fillStyle(roofLight, 1);
    roof.fillTriangle(2, -135, 100, -53, 2, -53);
    // Eaves sit directly against the top of the timber walls.
    roof.fillStyle(roofDark, 1);
    roof.fillRect(-108, -55, 216, 9);
    house.add(roof);
    house.setDepth(y + 80);

    this.houseColliders.push({ left: x - 91, right: x + 91, top: y - 53, bottom: y + 67 });

    this.add.text(x, y + 104, label, {
      fontFamily: 'monospace', fontSize: '12px', color: '#f8ebc9',
      stroke: '#493b2c', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(y + 110);
  }

  private createSceneryTree(x: number, y: number, variant: number) {
    const tree = this.add.container(x, y);
    const scale = 0.78 + variant * 0.1;
    tree.add([
      this.add.ellipse(0, 29, 82, 24, 0x30472e, 0.3),
      this.add.rectangle(0, 3, 20, 68, 0x765034),
      this.add.rectangle(-5, 0, 6, 55, 0x98704a),
      this.add.rectangle(-24, -23, 45, 35, 0x32633b),
      this.add.rectangle(0, -48, 54, 43, 0x3e7943),
      this.add.rectangle(25, -24, 42, 36, 0x4b8747),
      this.add.rectangle(-7, -68, 25, 22, 0x57914d),
      this.add.rectangle(-17, -34, 9, 8, 0x82ad5a),
      this.add.rectangle(12, -55, 8, 7, 0x80ae5b),
    ]);
    tree.setScale(scale).setDepth(y + 30);
    tree.setSize(82 * scale, 94 * scale);
    this.nodes.push({ sprite: tree, kind: 'wood', x, y, amount: 3 });
  }

  private createFlower(x: number, y: number, type: number) {
    const colors = [0xf0d67a, 0xe7a6a2, 0xd7c6f0];
    const flower = this.add.container(x, y);
    flower.add([
      this.add.rectangle(0, 3, 3, 13, 0x477441),
      this.add.rectangle(-4, -4, 5, 5, colors[type]),
      this.add.rectangle(4, -4, 5, 5, colors[type]),
      this.add.rectangle(0, -8, 5, 5, 0xffedb0),
    ]);
    flower.setDepth(y + 2);
  }

  private createLantern(x: number, y: number) {
    const lamp = this.add.container(x, y);
    lamp.add([
      this.add.ellipse(0, 13, 28, 9, 0x35442c, 0.4),
      this.add.rectangle(0, -10, 5, 42, 0x65472f),
      this.add.rectangle(0, -30, 20, 24, 0xe6b75f).setStrokeStyle(3, 0x60472e),
      this.add.rectangle(0, -43, 26, 5, 0x61462e),
    ]);
    lamp.setDepth(y + 10);
    this.tweens.add({ targets: lamp.list[2], alpha: 0.65, duration: 1300, yoyo: true, repeat: -1 });
  }

  private createSign(x: number, y: number) {
    const sign = this.add.container(x, y);
    sign.add([
      this.add.ellipse(0, 17, 48, 13, 0x30472e, 0.35),
      this.add.rectangle(0, -4, 9, 52, 0x765034),
      this.add.rectangle(0, -24, 76, 25, 0xb98a50).setStrokeStyle(3, 0x65472f),
    ]);
    this.add.text(x, y - 30, 'ЛЕС →', { fontFamily: 'monospace', fontSize: '12px', color: '#fff0c8' }).setOrigin(0.5).setDepth(y + 5);
    sign.setDepth(y + 10);
  }

  private createResources() {
    for (let i = 0; i < 72; i++) {
      const x = 100 + (i * 211) % (this.worldWidth - 200);
      const y = 100 + (i * 149) % (this.worldHeight - 200);
      const inStarterSafeZone = Phaser.Math.Distance.Between(x, y, 830, 800) < 590;
      const nearPond = Phaser.Math.Distance.Between(x, y, 2240, 500) < 320;
      if (inStarterSafeZone || nearPond) continue;
      const kind = i % 4 === 0 ? 'stone' : 'wood';
      const node = this.add.container(x, y);
      if (kind === 'wood') {
        node.add([
          this.add.ellipse(0, 26, 72, 22, 0x30482e, 0.4),
          this.add.rectangle(0, 8, 18, 58, 0x765034).setStrokeStyle(2, 0x503b2b),
          this.add.rectangle(-2, -15, 18, 13, 0x9b7147),
          this.add.rectangle(-27, -21, 37, 34, 0x32663a),
          this.add.rectangle(0, -48, 52, 43, 0x3f7943),
          this.add.rectangle(29, -22, 38, 34, 0x4b8747),
          this.add.rectangle(-9, -64, 24, 20, 0x57914d),
          this.add.rectangle(-17, -33, 8, 7, 0x86b45c),
          this.add.rectangle(13, -54, 8, 7, 0x86b45c),
        ]);
      } else {
        node.add([
          this.add.ellipse(0, 20, 68, 20, 0x30482e, 0.4),
          this.add.polygon(0, -5, [-34, 12, -25, -17, -5, -33, 26, -18, 34, 9], 0x87999a).setStrokeStyle(3, 0x596c6e),
          this.add.polygon(-4, -13, [-18, 3, -13, -16, -3, -25, 7, -15], 0xb8c5bd),
        ]);
      }
      node.setSize(76, 86).setDepth(y + 25);
      this.nodes.push({ sprite: node, kind, x, y, amount: kind === 'wood' ? 3 : 2 });
    }
  }

  private drawHeroFrame(key: string, pose: number, chopping = false) {
    const g = this.make.graphics({ x: 0, y: 0 });
    const px = (x: number, y: number, w: number, h: number, color: number) => {
      g.fillStyle(color, 1); g.fillRect(x, y, w, h);
    };
    // Soft ground shadow and a fully pixel-built adventurer.
    g.fillStyle(0x263a25, 0.38); g.fillEllipse(16, 37, 25, 6);
    const stride = pose === 1 ? -2 : pose === 2 ? 2 : 0;
    px(9, 25 + stride, 6, 8, 0x344c3d); px(18, 25 - stride, 6, 8, 0x344c3d);
    px(8, 31 + stride, 8, 4, 0x49372b); px(17, 31 - stride, 8, 4, 0x49372b);
    px(9, 15, 15, 12, 0x397b86); px(7, 17, 4, 9, 0xc18a60); px(22, 17, 4, 9, 0xc18a60);
    px(10, 23, 14, 3, 0x9b713d); px(15, 23, 4, 3, 0xe2c078);
    px(11, 5, 12, 11, 0xe8b98a); px(9, 3, 15, 5, 0x4b3328);
    px(8, 6, 4, 7, 0x4b3328); px(21, 6, 4, 5, 0x4b3328);
    px(13, 9, 2, 2, 0x34251f); px(19, 9, 2, 2, 0x34251f);
    px(8, 16, 4, 8, 0x397b86); px(22, 16, 4, 8, 0x397b86);
    // Leather travel pack.
    px(5, 14, 4, 10, 0x8c5734); px(6, 16, 2, 5, 0xc18b4d);
    if (chopping) {
      // Raised arm and a readable wooden-handled axe.
      px(22, 12, 5, 5, 0xe8b98a); px(24, 7, 3, 8, 0x765034);
      px(25, 3, 3, 6, 0xb9c8c0); px(22, 3, 7, 3, 0xd7e0d5);
    }
    g.generateTexture(key, 32, 40); g.destroy();
  }

  private createPlayer() {
    this.drawHeroFrame('hero-idle', 0);
    this.drawHeroFrame('hero-walk-0', 1);
    this.drawHeroFrame('hero-walk-1', 0);
    this.drawHeroFrame('hero-walk-2', 2);
    this.drawHeroFrame('hero-chop-0', 0, true);
    this.drawHeroFrame('hero-chop-1', 1, true);
    this.drawHeroFrame('hero-chop-2', 2, true);
    this.anims.create({ key: 'hero-idle', frames: [{ key: 'hero-idle' }], frameRate: 1, repeat: -1 });
    this.anims.create({ key: 'hero-walk', frames: [{ key: 'hero-walk-0' }, { key: 'hero-walk-1' }, { key: 'hero-walk-2' }, { key: 'hero-walk-1' }], frameRate: 9, repeat: -1 });
    this.anims.create({ key: 'hero-chop', frames: [{ key: 'hero-chop-0' }, { key: 'hero-chop-1' }, { key: 'hero-chop-2' }, { key: 'hero-chop-1' }], frameRate: 8, repeat: 0 });
    this.playerSprite = this.add.sprite(700, 1110, 'hero-idle').setOrigin(0.5, 0.86).setScale(2).setDepth(1140);
    this.playerSprite.play('hero-idle');
    this.playerSprite.on(Phaser.Animations.Events.ANIMATION_COMPLETE, (animation: Phaser.Animations.Animation) => {
      if (animation.key === 'hero-chop') {
        this.isChopping = false;
        this.playerSprite.play('hero-idle');
      }
    });
  }

  update(_time: number, delta: number) {
    const speed = 210;
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    const up = this.cursors.up.isDown || this.keys.W.isDown;
    const down = this.cursors.down.isDown || this.keys.S.isDown;
    let dx = Number(right) - Number(left) + this.joystick.x;
    let dy = Number(down) - Number(up) + this.joystick.y;
    const length = Math.hypot(dx, dy);
    if (length > 1) { dx /= length; dy /= length; }
    const moving = length > 0.08 && !this.isChopping;
    if (!this.isChopping) {
      const nextX = Phaser.Math.Clamp(this.playerSprite.x + dx * speed * delta / 1000, 30, this.worldWidth - 30);
      const nextY = Phaser.Math.Clamp(this.playerSprite.y + dy * speed * delta / 1000, 30, this.worldHeight - 30);
      if (!this.isBlocked(nextX, this.playerSprite.y)) this.playerSprite.x = nextX;
      if (!this.isBlocked(this.playerSprite.x, nextY)) this.playerSprite.y = nextY;
    }
    if (moving) {
      this.moveTime += delta;
      this.facing = dx < -0.05 ? -1 : dx > 0.05 ? 1 : this.facing;
      this.playerSprite.setFlipX(this.facing < 0);
      if (this.playerSprite.anims.currentAnim?.key !== 'hero-walk') this.playerSprite.play('hero-walk');
    } else if (!this.isChopping && this.playerSprite.anims.currentAnim?.key !== 'hero-idle') {
      this.playerSprite.play('hero-idle');
    }
    this.playerSprite.setDepth(this.playerSprite.y + 35);
  }

  gatherNearby() {
    const target = this.nodes
      .filter((node) => node.amount > 0 && Phaser.Math.Distance.Between(this.playerSprite.x, this.playerSprite.y, node.x, node.y) < 125)
      .sort((a, b) => Phaser.Math.Distance.Between(this.playerSprite.x, this.playerSprite.y, a.x, a.y) - Phaser.Math.Distance.Between(this.playerSprite.x, this.playerSprite.y, b.x, b.y))[0];
    if (!target) {
      this.showHint('Подойди ближе и нажми на дерево или камень');
      return;
    }
    this.gatherTarget(target);
  }

  private gatherTarget(target: ResourceNode) {
    if (this.isChopping || target.amount <= 0) return;
    if (Phaser.Math.Distance.Between(this.playerSprite.x, this.playerSprite.y, target.x, target.y) > 155) {
      this.showHint('Подойди ближе, чтобы взаимодействовать');
      return;
    }
    this.isChopping = true;
    this.playerSprite.play('hero-chop', true);
    this.playerSprite.setFlipX(target.x < this.playerSprite.x);
    target.sprite.setAngle(0);
    this.tweens.add({ targets: target.sprite, angle: { from: -3, to: 3 }, duration: 85, yoyo: true, repeat: 3, onComplete: () => target.sprite?.setAngle(0) });
    target.amount--;
    if (target.kind === 'wood') this.wood++;
    else this.stone++;
    if (target.amount === 0) {
      target.sprite.destroy();
      this.nodes = this.nodes.filter((node) => node !== target);
    } else {
      target.sprite.setAlpha(0.72);
    }
    this.showHint(target.kind === 'wood' ? '🪓 +1 дерево' : '⛏ +1 камень', 2600);
    window.dispatchEvent(new Event('everland:resources'));
  }

  private isBlocked(x: number, y: number): boolean {
    // The sprite's feet are the movement anchor, so slightly expand each building footprint.
    return this.houseColliders.some((rect) =>
      x + 13 > rect.left && x - 13 < rect.right &&
      y + 5 > rect.top && y - 9 < rect.bottom
    );
  }

  private showHint(message: string, duration = 2200) {
    const hint = document.querySelector<HTMLElement>('#hint');
    if (!hint) return;
    hint.textContent = message;
    hint.classList.add('visible');
    this.hintEvent?.remove(false);
    this.hintEvent = this.time.delayedCall(duration, () => {
      hint.classList.remove('visible');
    });
  }

  private tryGatherAt(x: number, y: number) {
    const target = this.nodes
      .filter((node) => node.amount > 0 && Phaser.Math.Distance.Between(x, y, node.x, node.y) < 90)
      .sort((a, b) => Phaser.Math.Distance.Between(x, y, a.x, a.y) - Phaser.Math.Distance.Between(x, y, b.x, b.y))[0];
    if (!target) return;
    this.gatherTarget(target);
  }
}
