import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AssignmentLocationRecord,
  AssignmentScreen,
  AssignmentSessionRecord,
  ChooseAssignmentLocationDto,
  CloseAssignmentSessionDto,
  InitAssignmentSessionDto,
} from './dto/assignment.dto';

function toShortName(value: string): string {
  return value.replace(/^(Carrinho|Cart|Carrito)\s+/i, '').trim();
}

@Injectable()
export class AssignmentsService {
  private readonly sessions = new Map<string, AssignmentSessionRecord>();

  private normalizeLocations(
    raw: InitAssignmentSessionDto['locations'],
    fallbackNetwork: string,
  ): AssignmentLocationRecord[] {
    return raw.map((loc) => ({
      id: loc.id.trim(),
      name: loc.name.trim(),
      shortName: toShortName(loc.name),
      address: loc.address?.trim() || fallbackNetwork,
    }));
  }

  private resolveScreen(
    locations: AssignmentLocationRecord[],
    active: boolean,
    requested?: AssignmentScreen,
  ): AssignmentScreen {
    if (!active) return 'logout';
    if (requested === 'logout') return 'logout';
    if (!locations.length) return 'blocked';
    return requested ?? 'confirm';
  }

  getSession(userId: string): AssignmentSessionRecord {
    const session = this.sessions.get(userId.trim());
    if (!session) {
      throw new NotFoundException(
        `Assignment session for user '${userId}' was not found`,
      );
    }
    return session;
  }

  initSession(dto: InitAssignmentSessionDto): AssignmentSessionRecord {
    const userId = dto.userId.trim();
    const network = dto.network.trim();
    const locations = this.normalizeLocations(dto.locations, network);
    const requestedLocationId = dto.locationId?.trim();
    const selectedLocation =
      locations.find((loc) => loc.id === requestedLocationId) ?? locations[0];

    const record: AssignmentSessionRecord = {
      userId,
      userName: dto.userName.trim(),
      profile: dto.profile,
      network,
      ...(selectedLocation ? { locationId: selectedLocation.id } : {}),
      locations,
      screen: this.resolveScreen(locations, true),
      active: true,
      canReturn: Boolean(selectedLocation),
      updatedAt: new Date().toISOString(),
    };

    this.sessions.set(userId, record);
    return record;
  }

  chooseLocation(
    userId: string,
    dto: ChooseAssignmentLocationDto,
  ): AssignmentSessionRecord {
    const existing = this.getSession(userId);
    const targetId = dto.locationId.trim();
    const matched = existing.locations.find((loc) => loc.id === targetId);
    if (!matched) {
      throw new BadRequestException(
        `Location '${targetId}' is not assigned to user '${userId}'`,
      );
    }

    const updated: AssignmentSessionRecord = {
      ...existing,
      active: true,
      locationId: matched.id,
      screen: 'confirm',
      canReturn: true,
      updatedAt: new Date().toISOString(),
    };

    this.sessions.set(existing.userId, updated);
    return updated;
  }

  refreshLocations(userId: string): AssignmentSessionRecord {
    const existing = this.getSession(userId);
    const nextScreen = this.resolveScreen(existing.locations, existing.active);

    const updated: AssignmentSessionRecord = {
      ...existing,
      screen: nextScreen,
      updatedAt: new Date().toISOString(),
    };

    this.sessions.set(existing.userId, updated);
    return updated;
  }

  setScreen(userId: string, screen: AssignmentScreen): AssignmentSessionRecord {
    const existing = this.getSession(userId);
    const resolved = this.resolveScreen(
      existing.locations,
      existing.active,
      screen,
    );

    const updated: AssignmentSessionRecord = {
      ...existing,
      screen: resolved,
      updatedAt: new Date().toISOString(),
    };

    this.sessions.set(existing.userId, updated);
    return updated;
  }

  closeSession(
    userId: string,
    dto: CloseAssignmentSessionDto,
  ): AssignmentSessionRecord {
    const existing = this.getSession(userId);
    const now = new Date().toISOString();

    const updated: AssignmentSessionRecord = {
      ...existing,
      active: false,
      screen: 'logout',
      canReturn: false,
      closedAt: now,
      updatedAt: now,
      ...(dto.reason?.trim() ? { closeReason: dto.reason.trim() } : {}),
    };

    this.sessions.set(existing.userId, updated);
    return updated;
  }
}
