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
  private solidRects: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  private waterAreas: Array<{ x: number; y: number; radiusX: number; radiusY: number }> = [];
  private hintEvent?: Phaser.Time.TimerEvent;
  private joystick = { x: 0, y: 0 };
  private touchOrigin: { x: number; y: number; worldX: number; worldY: number } | null = null;
  private touchMoved = false;
  private moveTime = 0;
  private facing = 1;
  wood = 0;
  stone = 0;
  boards = 0;
  campfires = 0;
  private worldWidth = 4200;
  private worldHeight = 2600;

  constructor() { super('WorldScene'); }

  create() {
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.houseColliders = [];
    this.solidRects = [];
    this.waterAreas = [];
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

    this.drawSnowBiome();

    // Quiet pond with layered shoreline.
    g.fillStyle(0x3f6744, 0.45).fillEllipse(2240, 520, 610, 350);
    g.fillStyle(0xd0bd7d, 1).fillEllipse(2240, 505, 560, 300);
    g.fillStyle(0x4c9eaa, 1).fillEllipse(2240, 493, 520, 270);
    this.waterAreas.push({ x: 2240, y: 493, radiusX: 260, radiusY: 135 });
    g.fillStyle(0x70c0c0, 0.6).fillEllipse(2200, 450, 300, 65);
    g.fillStyle(0xb4e0c8, 0.55).fillEllipse(2300, 525, 150, 18);
    g.fillStyle(0x3c777b, 0.55).fillEllipse(2370, 485, 70, 13);

    // Large, enclosed starter lobby: one broad landscaped territory.
    g.fillStyle(0x806947, 0.32).fillRoundedRect(330, 390, 1220, 1120, 72);
    g.fillStyle(0xc9b184, 1).fillRoundedRect(350, 410, 1180, 1080, 64);
    g.lineStyle(12, 0x806947, 0.8).strokeRoundedRect(350, 410, 1180, 1080, 64);
    g.lineStyle(4, 0xe7d2a4, 0.85).strokeRoundedRect(370, 430, 1140, 1040, 52);
    // Warm stone paving with a subtle tile pattern.
    for (let y = 450; y < 1450; y += 42) {
      for (let x = 390; x < 1490; x += 42) {
        const seed = (x * 13 + y * 7) % 5;
        g.fillStyle(seed === 0 ? 0xb39b70 : seed === 1 ? 0xd7c297 : 0xc8b184, 0.42);
        g.fillRoundedRect(x, y, 36, 34, 5);
      }
    }
    this.createLobbyGardens();
    this.createLobbyFountain(940, 950);
    this.createShopStall(590, 950, 'МАГАЗИН');
    this.createShopStall(1290, 950, 'ЛАВКА');
    this.createLantern(420, 600);
    this.createLantern(1460, 600);
    this.createLantern(420, 1300);
    this.createLantern(1460, 1300);
    this.createSign(1580, 950);

    // Forest framing the village.
    for (let i = 0; i < 125; i++) {
      const x = (i * 193 + 70) % this.worldWidth;
      const y = (i * 127 + 90) % this.worldHeight;
      const inStarterSafeZone = Phaser.Math.Distance.Between(x, y, 940, 950) < 790;
      const nearPond = Phaser.Math.Distance.Between(x, y, 2240, 500) < 330;
      if (x < 2920 && !inStarterSafeZone && !nearPond && Phaser.Math.Distance.Between(x, y, 650, 1150) > 180) this.createSceneryTree(x, y, i % 4);
    }

    this.add.text(940, 365, 'ЛОББИ EVERLAND', {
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



  private drawSnowBiome() {
    const g = this.add.graphics();
    // Snowfield begins beyond the forest, with a jagged natural border.
    g.fillStyle(0xc9dce0, 1).fillRect(3000, 0, 1200, this.worldHeight);
    for (let y = 0; y < this.worldHeight; y += 48) {
      for (let x = 3000; x < this.worldWidth; x += 48) {
        const seed = (x * 19 + y * 23) % 13;
        g.fillStyle(seed < 3 ? 0xe7f0ed : seed > 9 ? 0xb9d0d5 : 0xd4e3e3, 1);
        g.fillRect(x, y, 48, 48);
        g.fillStyle(0xffffff, 0.38);
        g.fillRect(x + 8 + seed % 9, y + 10, 12, 3);
        g.fillRect(x + 28, y + 29 + seed % 7, 7, 3);
      }
    }
    // A soft, broken transition of snow patches along the forest edge.
    for (let y = 0; y < this.worldHeight; y += 105) {
      const edge = 2920 + ((y * 17) % 150);
      g.fillStyle(0xd5e4df, 0.88);
      g.fillEllipse(edge, y + 35, 260, 145);
      g.fillStyle(0xe7efeb, 0.72);
      g.fillEllipse(edge + 48, y + 22, 150, 88);
    }
    // Distant icy mountain ridge.
    g.fillStyle(0x9bb8c2, 1);
    g.fillTriangle(3100, 650, 3400, 110, 3710, 650);
    g.fillTriangle(3440, 620, 3790, 40, 4140, 620);
    g.fillStyle(0xeaf4f1, 1);
    g.fillTriangle(3400, 110, 3340, 235, 3470, 235);
    g.fillTriangle(3790, 40, 3710, 180, 3860, 180);
    g.fillStyle(0x789ba8, 0.45);
    g.fillTriangle(3100, 650, 3400, 110, 3500, 650);
    // Frozen lake with layered icy shore.
    g.fillStyle(0x9ab8bd, 0.55).fillEllipse(3650, 1740, 650, 390);
    g.fillStyle(0xeaf0e8, 1).fillEllipse(3650, 1720, 590, 330);
    g.fillStyle(0x83bdc8, 1).fillEllipse(3650, 1705, 530, 275);
    g.fillStyle(0xd8f0ed, 0.7).fillEllipse(3550, 1650, 210, 34);
    g.fillStyle(0xf4ffff, 0.55).fillEllipse(3740, 1770, 160, 20);
    this.waterAreas.push({ x: 3650, y: 1705, radiusX: 265, radiusY: 138 });
    this.add.text(3600, 1450, 'ЗАМЁРЗШЕЕ ОЗЕРО', {
      fontFamily: 'monospace', fontSize: '19px', color: '#f5ffff',
      stroke: '#537b89', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(100);
    this.add.text(3550, 300, 'СНЕЖНЫЕ ПЕРЕВАЛЫ', {
      fontFamily: 'monospace', fontSize: '24px', color: '#ffffff',
      stroke: '#567887', strokeThickness: 6,
      shadow: { offsetX: 2, offsetY: 3, color: '#587987', blur: 0, fill: true },
    }).setOrigin(0.5).setDepth(100);
    // Snow-covered conifers and mineral deposits.
    const pines: Array<[number, number]> = [
      [3160,850],[3310,980],[3900,760],[4070,920],[3220,1390],
      [3420,1280],[3970,1320],[4120,1510],[3130,1930],[3340,2180],
      [3890,2180],[4100,2350],[3500,2420],[3750,1050]
    ];
    pines.forEach(([x,y],i) => this.createSnowPine(x,y,i%3));
    const rocks: Array<[number,number]> = [
      [3260,560],[3490,830],[4050,570],[3160,1640],[3400,1950],
      [3950,1940],[4140,1840],[3650,2290],[3820,900]
    ];
    rocks.forEach(([x,y]) => this.createSnowRock(x,y));
  }

  private createSnowPine(x: number, y: number, variant: number) {
    const tree = this.add.container(x, y);
    const scale = 0.9 + variant * 0.12;
    tree.add([
      this.add.ellipse(0, 28, 86, 24, 0x829da0, 0.28),
      this.add.rectangle(0, 5, 18, 62, 0x76543d),
      this.add.triangle(0, -42, -42, 44, 42, 44, 0x285b58),
      this.add.triangle(0, -67, -35, 38, 35, 38, 0x34716b),
      this.add.triangle(0, -91, -26, 31, 26, 31, 0x43847a),
      this.add.triangle(-5, -63, -24, 22, 10, 22, 0xeaf2ed),
      this.add.triangle(7, -91, -16, 18, 17, 18, 0xf4f8f2),
      this.add.rectangle(-1, -6, 8, 10, 0x9a7652),
    ]);
    tree.setScale(scale).setDepth(y + 30);
    this.nodes.push({ sprite: tree, kind: 'wood', x, y, amount: 3 });
  }

  private createSnowRock(x: number, y: number) {
    const rock = this.add.container(x, y);
    rock.add([
      this.add.ellipse(0, 20, 72, 20, 0x829da0, 0.3),
      this.add.polygon(0, -4, [-36,12,-27,-17,-7,-34,27,-18,36,10], 0x718c99).setStrokeStyle(3,0x506e7b),
      this.add.polygon(-4,-15,[-20,2,-14,-18,-3,-28,9,-16],0xe8f1ed),
      this.add.polygon(17,-7,[7,4,13,-13,25,-17,30,-3],0xb8cdd0),
    ]);
    rock.setDepth(y + 25);
    this.nodes.push({ sprite: rock, kind: 'stone', x, y, amount: 2 });
  }

  private createLobbyFountain(x: number, y: number) {
    const fountain = this.add.container(x, y);
    fountain.add([
      this.add.ellipse(0, 42, 250, 62, 0x34472e, 0.28),
      this.add.ellipse(0, 22, 218, 66, 0x897957).setStrokeStyle(10, 0x5f5039),
      this.add.ellipse(0, 14, 190, 52, 0xc7d4c2).setStrokeStyle(5, 0xeee0bb),
      this.add.ellipse(0, 10, 160, 39, 0x54aeb4).setStrokeStyle(4, 0x367f88),
      this.add.ellipse(-28, 1, 58, 12, 0x9be0d5, 0.65),
      this.add.rectangle(0, -18, 34, 48, 0xb6b8a4).setStrokeStyle(4, 0x747967),
      this.add.ellipse(0, -43, 82, 24, 0x9da995).setStrokeStyle(5, 0x697565),
      this.add.ellipse(0, -47, 62, 15, 0x4caeb6),
      this.add.rectangle(-5, -77, 10, 34, 0x9ca995),
      this.add.triangle(0, -91, -15, 20, 15, 20, 0x68cbd0),
      this.add.circle(0, -111, 8, 0xa2edf0),
    ]);
    fountain.setDepth(y + 50);
    this.solidRects.push({ left: x - 105, right: x + 105, top: y - 25, bottom: y + 48 });
    const water = fountain.list[4] as Phaser.GameObjects.Ellipse;
    this.tweens.add({ targets: water, scaleX: 0.88, alpha: 0.55, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const jet = fountain.list[10] as Phaser.GameObjects.Triangle;
    this.tweens.add({ targets: jet, scaleY: 0.78, duration: 500, yoyo: true, repeat: -1 });
  }

  private createShopStall(x: number, y: number, label: string) {
    const stall = this.add.container(x, y);
    stall.add([
      this.add.ellipse(0, 68, 210, 34, 0x34472e, 0.28),
      this.add.rectangle(0, 24, 172, 82, 0x8b603d).setStrokeStyle(5, 0x5b402d),
      this.add.rectangle(0, -34, 196, 20, 0x67472f),
      this.add.rectangle(-82, -4, 12, 112, 0x67472f),
      this.add.rectangle(82, -4, 12, 112, 0x67472f),
      this.add.rectangle(0, -59, 204, 48, 0xb65f46).setStrokeStyle(4, 0x70432f),
      this.add.rectangle(-68, -59, 40, 48, 0xe0bd78),
      this.add.rectangle(0, -59, 40, 48, 0xf0d9a4),
      this.add.rectangle(68, -59, 40, 48, 0xe0bd78),
      this.add.rectangle(0, 7, 150, 12, 0xd1a66b),
      this.add.rectangle(-45, -4, 28, 20, 0x6b8b4e),
      this.add.rectangle(0, -4, 28, 20, 0xc18a4d),
      this.add.rectangle(45, -4, 28, 20, 0x9d5940),
    ]);
    stall.setDepth(y + 35);
    this.solidRects.push({ left: x - 102, right: x + 102, top: y - 82, bottom: y + 70 });
    this.add.text(x, y - 100, label, {
      fontFamily: 'monospace', fontSize: '17px', color: '#fff2cf',
      stroke: '#493b2c', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(y + 80);
  }

  private createLobbyGardens() {
    // Four compact, symmetrical garden beds placed neatly in the lobby corners.
    const plots: Array<[number, number, number, number]> = [
      [690, 590, 150, 86], [1190, 590, 150, 86],
      [690, 1310, 150, 86], [1190, 1310, 150, 86],
    ];
    for (const [x, y, w, h] of plots) {
      const plot = this.add.container(x, y);
      plot.add([
        this.add.ellipse(0, h / 2 + 12, w + 26, 22, 0x34472e, 0.18),
        this.add.rectangle(0, 0, w + 12, h + 12, 0x8a603e).setStrokeStyle(4, 0x5e432e),
        this.add.rectangle(0, 0, w, h, 0x765034),
        this.add.rectangle(0, -h / 2 + 8, w - 10, 5, 0xb58a5b, 0.9),
      ]);
      // Three tidy crop rows with evenly spaced sprouts.
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 6; col++) {
          const px = -w / 2 + 18 + col * 23;
          const py = -h / 2 + 20 + row * 23;
          plot.add(this.add.ellipse(px, py + 4, 15, 8, 0x4d713e));
          plot.add(this.add.rectangle(px - 2, py - 1, 5, 9, 0x6f984c));
          plot.add(this.add.circle(px + 3, py - 6, 4, (row + col) % 2 ? 0xd7b85f : 0xaac66e));
        }
      }
      plot.setDepth(y + h / 2 + 10);
      this.solidRects.push({ left: x - w / 2 - 9, right: x + w / 2 + 9, top: y - h / 2 - 9, bottom: y + h / 2 + 9 });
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
    this.solidRects.push({ left: x - 12, right: x + 12, top: y - 2, bottom: y + 17 });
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
    this.solidRects.push({ left: x - 12, right: x + 12, top: y - 52, bottom: y + 18 });
  }

  private createResources() {
    for (let i = 0; i < 72; i++) {
      const x = 100 + (i * 211) % (this.worldWidth - 200);
      const y = 100 + (i * 149) % (this.worldHeight - 200);
      const inStarterSafeZone = Phaser.Math.Distance.Between(x, y, 940, 950) < 790;
      const nearPond = Phaser.Math.Distance.Between(x, y, 2240, 500) < 320;
      if (inStarterSafeZone || nearPond || x >= 2920) continue;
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
    this.playerSprite = this.add.sprite(940, 1085, 'hero-idle').setOrigin(0.5, 0.86).setScale(2).setDepth(1140);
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
    if (this.interactNearby()) return;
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

  craft(item: 'boards' | 'campfire'): boolean {
    if (item === 'boards') {
      if (this.wood < 10) return false;
      this.wood -= 10;
      this.boards += 4;
      this.showHint('🪵 Изготовлено 4 доски');
    } else {
      if (this.wood < 8 || this.stone < 4) return false;
      this.wood -= 8;
      this.stone -= 4;
      this.campfires += 1;
      this.showHint('🔥 Костёр добавлен в инвентарь');
    }
    window.dispatchEvent(new Event('everland:resources'));
    return true;
  }

  private isBlocked(x: number, y: number): boolean {
    // Collision is checked at the character's feet, not at the center of the sprite.
    const overlapsRect = (rect: { left: number; right: number; top: number; bottom: number }) =>
      x + 11 > rect.left && x - 11 < rect.right &&
      y + 4 > rect.top && y - 7 < rect.bottom;

    if (this.houseColliders.some(overlapsRect) || this.solidRects.some(overlapsRect)) return true;

    // Living trees and harvestable resource nodes have solid trunks/bases.
    if (this.nodes.some((node) => node.amount > 0 &&
      x + 17 > node.x - 19 && x - 17 < node.x + 19 &&
      y + 5 > node.y - 5 && y - 7 < node.y + 35
    )) return true;

    // The lake is not walkable: use an ellipse matching its visible water surface.
    if (this.waterAreas.some((area) => {
      const nx = (x - area.x) / (area.radiusX + 10);
      const ny = (y - area.y) / (area.radiusY + 10);
      return nx * nx + ny * ny < 1;
    })) return true;

    return false;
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

  private interactNearby(): boolean {
    const shop = [{ x: 590, y: 950 }, { x: 1290, y: 950 }]
      .find((point) => Phaser.Math.Distance.Between(this.playerSprite.x, this.playerSprite.y, point.x, point.y) < 185);
    if (!shop) return false;
    window.dispatchEvent(new CustomEvent('everland:open-panel', { detail: 'shop' }));
    return true;
  }

  private tryGatherAt(x: number, y: number) {
    const clickedShop = [{ x: 590, y: 950 }, { x: 1290, y: 950 }]
      .some((point) => Phaser.Math.Distance.Between(x, y, point.x, point.y) < 125);
    if (clickedShop) {
      if (!this.interactNearby()) this.showHint('Подойди ближе к торговой лавке');
      return;
    }
    const target = this.nodes
      .filter((node) => node.amount > 0 && Phaser.Math.Distance.Between(x, y, node.x, node.y) < 90)
      .sort((a, b) => Phaser.Math.Distance.Between(x, y, a.x, a.y) - Phaser.Math.Distance.Between(x, y, b.x, b.y))[0];
    if (!target) return;
    this.gatherTarget(target);
  }
}
