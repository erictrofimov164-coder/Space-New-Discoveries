export class Vector3 {
  public constructor(
    public x = 0,
    public y = 0,
    public z = 0,
  ) {}

  public clone(): Vector3 {
    return new Vector3(this.x, this.y, this.z);
  }

  public add(other: Vector3): Vector3 {
    return new Vector3(this.x + other.x, this.y + other.y, this.z + other.z);
  }

  public subtract(other: Vector3): Vector3 {
    return new Vector3(this.x - other.x, this.y - other.y, this.z - other.z);
  }

  public multiplyScalar(scalar: number): Vector3 {
    return new Vector3(this.x * scalar, this.y * scalar, this.z * scalar);
  }

  public dot(other: Vector3): number {
    return this.x * other.x + this.y * other.y + this.z * other.z;
  }

  public cross(other: Vector3): Vector3 {
    return new Vector3(
      this.y * other.z - this.z * other.y,
      this.z * other.x - this.x * other.z,
      this.x * other.y - this.y * other.x,
    );
  }

  public get lengthSquared(): number {
    return this.dot(this);
  }

  public get length(): number {
    return Math.sqrt(this.lengthSquared);
  }

  public normalized(): Vector3 {
    const magnitude = this.length;
    return magnitude > 0 ? this.multiplyScalar(1 / magnitude) : new Vector3();
  }
}
