import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'auction_events' })
export class AuctionEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  requestId!: string;

  @Column()
  impId!: string;

  @Column()
  siteDomain!: string;

  @Column({ type: 'float', default: 0 })
  bidFloor!: number;

  @Column({ nullable: true })
  winnerCampaignCode!: string | null;

  @Column({ type: 'float', nullable: true })
  clearingPrice!: number | null;

  @Column({ type: 'int' })
  latencyMs!: number;

  @CreateDateColumn()
  createdAt!: Date;
}
