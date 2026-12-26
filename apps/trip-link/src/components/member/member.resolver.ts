import type { Request, Response } from 'express';
import { AuthEntryGuard } from '../auth/guards/auth-entry.guard';
import { AuthCookieService } from '../auth/auth-cookie.service';
import { UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { GraphQLScalarType } from 'graphql';
import GraphQLUploadModule from 'graphql-upload/GraphQLUpload.mjs';
import { AgentsInquiry, LoginInput, MemberInput, MembersInquiry } from '../../libs/dto/member/member.input';
import { AuthPayload, Member, Members } from '../../libs/dto/member/member';
import { MemberAdminUpdate, MemberUpdate } from '../../libs/dto/member/member.update';
import { MemberType } from '../../libs/enums/member.enum';
import { AuthMember } from '../auth/decorators/auth-member.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthTokenPayload } from '../auth/auth.service';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { WithoutGuard } from '../auth/guards/without.guard';
import { FileUpload, UploadService } from '../upload/upload.service';
import { MemberService } from './member.service';

// graphql-upload ships JavaScript without TypeScript declarations.
const GraphQLUpload = GraphQLUploadModule as GraphQLScalarType;

@Resolver()
export class MemberResolver {
	constructor(
		private readonly memberService: MemberService,
		private readonly uploadService: UploadService,
		private readonly cookies: AuthCookieService,
	) {}

	@UseGuards(AuthEntryGuard)
	@Mutation(() => AuthPayload)
	public async signup(
		@Args('input') input: MemberInput,
		@Context() context: { req: Request; res: Response },
	): Promise<AuthPayload> {
		const payload = await this.memberService.signup(input, { userAgent: context.req.headers['user-agent'] });
		this.cookies.set(context.res, payload);
		return { accessToken: payload.accessToken, member: payload.member };
	}
	@UseGuards(AuthEntryGuard)
	@Mutation(() => AuthPayload)
	public async login(
		@Args('input') input: LoginInput,
		@Context() context: { req: Request; res: Response },
	): Promise<AuthPayload> {
		const payload = await this.memberService.login(input, { userAgent: context.req.headers['user-agent'] });
		this.cookies.set(context.res, payload);
		return { accessToken: payload.accessToken, member: payload.member };
	}

	@UseGuards(AuthGuard)
	@Mutation(() => AuthPayload)
	public updateMember(
		@Args('input') input: MemberUpdate,
		@AuthMember('sub') memberId: string,
		@AuthMember('sid') sid: string,
	): Promise<AuthPayload> {
		return this.memberService.updateMember(memberId, input, sid);
	}

	@UseGuards(AuthGuard)
	@Query(() => String)
	public checkAuth(@AuthMember('memberNick') memberNick: string): string {
		return `Hi ${memberNick}`;
	}

	@UseGuards(AuthGuard)
	@Query(() => Member)
	public getCurrentMember(@AuthMember('sub') memberId: string): Promise<Member> {
		return this.memberService.getMember(memberId);
	}

	@Roles(MemberType.USER, MemberType.AGENT)
	@UseGuards(RolesGuard)
	@Query(() => String)
	public checkAuthRoles(@AuthMember() authMember: AuthTokenPayload): string {
		return `Hi ${authMember.memberNick}, you are ${authMember.memberType} (memberId: ${authMember.sub})`;
	}

	@UseGuards(WithoutGuard)
	@Query(() => Member)
	public getMember(
		@Args('memberId') memberId: string,
		@AuthMember() authMember: AuthTokenPayload | null,
	): Promise<Member> {
		return this.memberService.getMemberProfile(memberId, this.getViewerId(authMember));
	}

	@UseGuards(WithoutGuard)
	@Query(() => Members)
	public getAgents(
		@Args('input') input: AgentsInquiry,
		@AuthMember() authMember: AuthTokenPayload | null,
	): Promise<Members> {
		return this.memberService.getAgents(input, this.getViewerId(authMember));
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Members)
	public getAllMembersByAdmin(@Args('input') input: MembersInquiry): Promise<Members> {
		return this.memberService.getAllMembersByAdmin(input);
	}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Member)
	public updateMemberByAdmin(
		@Args('input') input: MemberAdminUpdate,
		@AuthMember('sub') adminId: string,
	): Promise<Member> {
		return this.memberService.updateMemberByAdmin(adminId, input);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => Member)
	public likeTargetMember(
		@Args('memberId') targetMemberId: string,
		@AuthMember('sub') memberId: string,
	): Promise<Member> {
		return this.memberService.likeTargetMember(memberId, targetMemberId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => String)
	public async imageUploader(
		@Args({ name: 'file', type: () => GraphQLUpload }) file: unknown,
		@Args('target') target: string,
		@AuthMember('sub') memberId: string,
	): Promise<string> {
		return this.uploadService.uploadImage(file as Promise<FileUpload>, target, memberId);
	}

	@UseGuards(AuthGuard)
	@Mutation(() => [String])
	public async imagesUploader(
		@Args('files', { type: () => [GraphQLUpload] }) files: Promise<FileUpload>[],
		@Args('target') target: string,
		@AuthMember('sub') memberId: string,
	): Promise<string[]> {
		return this.uploadService.uploadImages(files, target, memberId);
	}

	private getViewerId(authMember: AuthTokenPayload | null): string | null {
		if (!authMember || ![MemberType.USER, MemberType.AGENT].includes(authMember.memberType)) return null;
		return authMember.sub;
	}
}
