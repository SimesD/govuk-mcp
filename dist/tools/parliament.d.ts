export declare const parliamentTools: ({
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            name: {
                type: string;
                description: string;
            };
            postcode: {
                type: string;
                description: string;
            };
            constituency: {
                type: string;
                description: string;
            };
            query?: undefined;
            start_date?: undefined;
            end_date?: undefined;
            member_name?: undefined;
            limit?: undefined;
            division_id?: undefined;
            answering_body?: undefined;
            member_id?: undefined;
        };
        required?: undefined;
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            query: {
                type: string;
                description: string;
            };
            start_date: {
                type: string;
                description: string;
            };
            end_date: {
                type: string;
                description: string;
            };
            member_name: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            name?: undefined;
            postcode?: undefined;
            constituency?: undefined;
            division_id?: undefined;
            answering_body?: undefined;
            member_id?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            division_id: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            name?: undefined;
            postcode?: undefined;
            constituency?: undefined;
            query?: undefined;
            start_date?: undefined;
            end_date?: undefined;
            member_name?: undefined;
            answering_body?: undefined;
            member_id?: undefined;
        };
        required?: undefined;
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            query: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            name?: undefined;
            postcode?: undefined;
            constituency?: undefined;
            start_date?: undefined;
            end_date?: undefined;
            member_name?: undefined;
            division_id?: undefined;
            answering_body?: undefined;
            member_id?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            query: {
                type: string;
                description: string;
            };
            answering_body: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            name?: undefined;
            postcode?: undefined;
            constituency?: undefined;
            start_date?: undefined;
            end_date?: undefined;
            member_name?: undefined;
            division_id?: undefined;
            member_id?: undefined;
        };
        required: string[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: string;
        properties: {
            member_id: {
                type: string;
                description: string;
            };
            limit: {
                type: string;
                description: string;
            };
            name?: undefined;
            postcode?: undefined;
            constituency?: undefined;
            query?: undefined;
            start_date?: undefined;
            end_date?: undefined;
            member_name?: undefined;
            division_id?: undefined;
            answering_body?: undefined;
        };
        required: string[];
    };
})[];
export declare function handleParliamentTool(name: string, args: any): Promise<string>;
