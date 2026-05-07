import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'campaigns' })
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  code!: string;

  @Column()
  advertiser!: string;

  @Column({ type: 'varchar' })
  creativeUrl!: string;

  @Column({ type: 'float' })
  bidCpm!: number;

  @Column({ type: 'float', default: 0 })
  budgetLimit!: number;

  @Column({ type: 'float', default: 0 })
  spentBudget!: number;

  @Column({ default: true })
  active!: boolean;

  @Column({ type: 'simple-array', default: '' })
  supportedFormats!: string[];

  @Column({ type: 'simple-array', default: '' })
  domains!: string[];

  @Column({ type: 'int', default: 100 })
  pacingWeight!: number;
}
